import {
  fieldDef,
  type ExtractRequest,
  type Extractor,
  type FieldId,
  type FieldValue,
  type FormEngine,
  type FormState,
  type LocalStore,
  type RegistrationRecord,
  type SyncQueue,
  type Transcriber,
  type TurnContext,
  type Utterance,
  type VoiceIO,
} from "@apniboli/core";

export type Phase = "idle" | "listening" | "transcribing" | "extracting" | "speaking" | "done";

const TRANSITIONS: Record<Phase, readonly Phase[]> = {
  idle: ["listening", "speaking"],
  listening: ["transcribing", "extracting", "speaking", "done", "idle"],
  transcribing: ["extracting", "listening", "idle"],
  extracting: ["speaking", "listening", "done", "idle"],
  speaking: ["listening", "done", "idle"],
  done: ["idle"],
};

export function canTransition(from: Phase, to: Phase): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}

export interface AgentDeps {
  readonly engine: FormEngine;
  readonly store: LocalStore;
  readonly sync: Pick<SyncQueue, "flushNow">;
  readonly voice: VoiceIO;
  readonly transcriber: Transcriber;
  readonly extractor: Extractor;
  readonly now: () => string;
  readonly newId: () => string;
  readonly recentTurnLimit?: number;
}

export interface AgentSnapshot {
  readonly phase: Phase;
  readonly state: FormState | null;
  readonly visible: readonly FieldId[];
  readonly resumable: boolean;
  readonly lastTranscript: string | null;
  readonly heardVia: string | null;
  readonly lastAgentLine: Utterance | null;
  readonly record: RegistrationRecord | null;
  readonly micAvailable: boolean;
  readonly error: string | null;
}

export interface TurnController {
  getSnapshot(): AgentSnapshot;
  subscribe(listener: () => void): () => void;
  load(): Promise<void>;
  startNew(): Promise<void>;
  resume(): Promise<void>;
  submitText(text: string): Promise<void>;
  submitAudio(audio: Float32Array, sampleRate: number): Promise<void>;
  bargeIn(): void;
  reset(): Promise<void>;
}

type TurnInput = { readonly kind: "text"; readonly text: string } | { readonly kind: "audio"; readonly audio: Float32Array; readonly sampleRate: number };

const INITIAL: AgentSnapshot = {
  phase: "idle",
  state: null,
  visible: [],
  resumable: false,
  lastTranscript: null,
  heardVia: null,
  lastAgentLine: null,
  record: null,
  micAvailable: false,
  error: null,
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function answeredValues(state: FormState): Partial<Record<FieldId, FieldValue>> {
  const answered: Partial<Record<FieldId, FieldValue>> = {};
  for (const [id, captured] of Object.entries(state.answers) as [FieldId, FormState["answers"][FieldId]][]) {
    if (captured) answered[id] = captured.value;
  }
  return answered;
}

export function buildExtractRequest(state: FormState, transcript: string, recentTurns: readonly TurnContext[]): ExtractRequest | null {
  const activeField = state.pendingConfirm?.field ?? state.activeField;
  if (!activeField) return null;
  return {
    sessionId: state.sessionId,
    activeField,
    awaiting: state.pendingConfirm ? "confirm" : "answer",
    transcript,
    answered: answeredValues(state),
    recentTurns,
  };
}

export function resumePrompt(state: FormState): Utterance | null {
  if (state.pendingConfirm) {
    return { text: `"${state.pendingConfirm.candidate.heard}", क्या यह सही है?`, lang: "hi-IN", purpose: "confirm" };
  }
  if (state.activeField) {
    return { text: fieldDef(state.activeField).question.hi, lang: "hi-IN", purpose: "question" };
  }
  return null;
}

export function createTurnController(deps: AgentDeps): TurnController {
  const listeners = new Set<() => void>();
  const turnLimit = deps.recentTurnLimit ?? 6;
  let snapshot = INITIAL;
  let recentTurns: TurnContext[] = [];
  let chain: Promise<void> = Promise.resolve();
  let speechEpoch = 0;
  let voiceStarted = false;

  const update = (patch: Partial<AgentSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  };

  const go = (to: Phase, patch: Partial<AgentSnapshot> = {}) => {
    if (!canTransition(snapshot.phase, to)) throw new Error(`illegal transition ${snapshot.phase} -> ${to}`);
    update({ ...patch, phase: to });
  };

  const visibleOf = (state: FormState): FieldId[] => deps.engine.visibleFields(state).map((f) => f.id);

  const remember = (turns: readonly TurnContext[]) => {
    recentTurns = [...recentTurns, ...turns].slice(-turnLimit);
  };

  const enqueue = (work: () => Promise<void>): Promise<void> => {
    const next = chain.then(work, work);
    chain = next.catch(() => undefined);
    return next;
  };

  const speakAll = async (utterances: readonly Utterance[], after: Phase) => {
    if (utterances.length === 0) {
      go(after);
      return;
    }
    const epoch = ++speechEpoch;
    go("speaking");
    for (const utterance of utterances) {
      if (epoch !== speechEpoch) break;
      update({ lastAgentLine: utterance });
      try {
        await deps.voice.speak(utterance);
      } catch (error) {
        update({ error: `speech failed: ${message(error)}` });
      }
    }
    if (epoch === speechEpoch) go(after);
    else if (after === "done") go("done");
  };

  const ensureVoice = async () => {
    if (voiceStarted) return;
    voiceStarted = true;
    try {
      await deps.voice.start({
        onSpeechStart: () => controller.bargeIn(),
        onUtterance: (audio, sampleRate) => void controller.submitAudio(audio, sampleRate),
      });
      update({ micAvailable: true });
    } catch (error) {
      update({ micAvailable: false, error: `mic unavailable: ${message(error)}` });
    }
  };

  const stopVoice = async () => {
    if (!voiceStarted) return;
    voiceStarted = false;
    try {
      await deps.voice.stop();
    } catch (error) {
      update({ error: `mic stop failed: ${message(error)}` });
    }
    update({ micAvailable: false });
  };

  const transcribe = async (input: TurnInput): Promise<{ text: string; via: string }> => {
    if (input.kind === "text") return { text: input.text.trim(), via: "typed" };
    go("transcribing");
    const stt = await deps.transcriber.transcribe(input.audio, input.sampleRate);
    return { text: stt.text.trim(), via: stt.provider };
  };

  const runTurn = async (input: TurnInput) => {
    const state = snapshot.state;
    if (!state || snapshot.phase === "idle" || snapshot.phase === "done") return;
    try {
      const heard = await transcribe(input);
      if (!heard.text) {
        go("listening");
        return;
      }
      update({ lastTranscript: heard.text, heardVia: heard.via, error: null });
      const request = buildExtractRequest(state, heard.text, recentTurns);
      if (!request) {
        go("listening");
        return;
      }
      go("extracting");
      const result = await deps.extractor.extract(request);
      const transition = deps.engine.apply(state, result);
      const next = transition.state;
      const complete = deps.engine.isComplete(next);
      const say: Utterance[] = [...transition.say];
      let record: RegistrationRecord | null = null;
      if (complete) {
        say.push(deps.engine.summary(next));
        record = deps.engine.toRecord(next, deps.now());
      }

      await deps.store.saveState(next);
      const at = deps.now();
      const turns: TurnContext[] = [{ role: "speaker", text: heard.text }, ...say.map((u) => ({ role: "agent" as const, text: u.text }))];
      for (const turn of turns) await deps.store.appendTurn(next.sessionId, { ...turn, at });
      if (record) {
        await deps.store.enqueueRecord(record);
        await deps.store.closeSession(next.sessionId);
        deps.sync.flushNow().catch((error: unknown) => update({ error: `sync failed: ${message(error)}` }));
      }
      remember(turns);
      update({ state: next, visible: visibleOf(next), record });

      await speakAll(say, complete ? "done" : "listening");
      if (complete) await stopVoice();
    } catch (error) {
      const phase = controller.getSnapshot().phase;
      if (phase !== "idle" && phase !== "done") go("listening", { error: message(error) });
    }
  };

  const begin = async (state: FormState, say: readonly Utterance[]) => {
    recentTurns = [];
    update({ state, visible: visibleOf(state), resumable: false, record: null, lastTranscript: null, heardVia: null, lastAgentLine: null, error: null });
    remember(say.map((u) => ({ role: "agent", text: u.text })));
    await ensureVoice();
    await speakAll(say, "listening");
  };

  const controller: TurnController = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: () =>
      enqueue(async () => {
        try {
          const open = await deps.store.loadOpenSession();
          if (open && snapshot.phase === "idle" && !snapshot.state) update({ state: open, visible: visibleOf(open), resumable: true });
        } catch (error) {
          update({ error: `could not load saved session: ${message(error)}` });
        }
      }),
    startNew: () =>
      enqueue(async () => {
        if (snapshot.phase !== "idle") return;
        try {
          const transition = deps.engine.start(deps.newId(), deps.now());
          await deps.store.saveState(transition.state);
          const at = deps.now();
          for (const u of transition.say) await deps.store.appendTurn(transition.state.sessionId, { role: "agent", text: u.text, at });
          await begin(transition.state, transition.say);
        } catch (error) {
          update({ error: `could not start: ${message(error)}` });
        }
      }),
    resume: () =>
      enqueue(async () => {
        const state = snapshot.state;
        if (snapshot.phase !== "idle" || !state || !snapshot.resumable) return;
        const prompt = resumePrompt(state);
        await begin(state, prompt ? [prompt] : []);
      }),
    submitText(text) {
      if (snapshot.phase === "speaking") controller.bargeIn();
      return enqueue(() => runTurn({ kind: "text", text }));
    },
    submitAudio(audio, sampleRate) {
      return enqueue(() => runTurn({ kind: "audio", audio, sampleRate }));
    },
    bargeIn() {
      if (snapshot.phase !== "speaking") return;
      speechEpoch++;
      deps.voice.stopSpeaking();
      go("listening");
    },
    reset() {
      speechEpoch++;
      if (snapshot.phase === "speaking") deps.voice.stopSpeaking();
      return enqueue(async () => {
        await stopVoice();
        recentTurns = [];
        snapshot = INITIAL;
        for (const listener of listeners) listener();
      });
    },
  };

  return controller;
}
