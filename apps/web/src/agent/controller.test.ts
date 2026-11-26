import { describe, expect, it } from "vitest";
import {
  fieldDef,
  type ExtractRequest,
  type ExtractionResult,
  type FormEngine,
  type FormState,
  type LocalStore,
  type Transcriber,
  type Utterance,
  type VoiceIO,
} from "@apniboli/core";
import { canTransition, createTurnController, type AgentDeps, type Phase } from "./controller";

const say = (text: string, purpose: Utterance["purpose"] = "question"): Utterance => ({ text, lang: "hi-IN", purpose });

const standInEngine: FormEngine = {
  start: (sessionId, now) => ({
    state: { sessionId, startedAt: now, answers: {}, pendingConfirm: null, activeField: "full_name", revision: 0 },
    say: [say("नाम?")],
  }),
  visibleFields: () => [fieldDef("full_name"), fieldDef("age")],
  apply(state, result) {
    const bump = (patch: Partial<FormState>): FormState => ({ ...state, ...patch, revision: state.revision + 1 });
    if (result.intent === "answer" && result.field === "full_name") {
      const candidate = { value: result.value, confidence: result.confidence, confirmed: false, heard: result.heard };
      return { state: bump({ pendingConfirm: { field: "full_name", candidate } }), say: [say(`${result.heard} सही है?`, "confirm")] };
    }
    if (result.intent === "confirm" && state.pendingConfirm) {
      const { field, candidate } = state.pendingConfirm;
      if (!result.accepted) return { state: bump({ pendingConfirm: null }), say: [say("फिर से बताइए", "reprompt")] };
      return {
        state: bump({ pendingConfirm: null, answers: { ...state.answers, [field]: { ...candidate, confirmed: true } }, activeField: "age" }),
        say: [say("ठीक है", "affirmation"), say("उम्र?")],
      };
    }
    if (result.intent === "answer" && result.field === "age") {
      const captured = { value: result.value, confidence: result.confidence, confirmed: false, heard: result.heard };
      return { state: bump({ answers: { ...state.answers, age: captured }, activeField: null }), say: [say("ठीक है", "affirmation")] };
    }
    return { state, say: [say("समझ नहीं आया", "reprompt")] };
  },
  isComplete: (state) => Boolean(state.answers.full_name && state.answers.age && !state.pendingConfirm),
  summary: () => say("सब भर गया", "summary"),
  toRecord: (state, now) => ({ id: `rec-${state.sessionId}`, sessionId: state.sessionId, capturedAt: now, revision: state.revision, fields: {} }),
};

const scriptedExtractor = (results: ExtractionResult[], seen: ExtractRequest[]) => ({
  name: "scripted",
  async extract(request: ExtractRequest) {
    seen.push(request);
    const next = results.shift();
    if (!next) throw new Error("no scripted result");
    return next;
  },
});

interface Harness {
  readonly deps: AgentDeps;
  readonly events: string[];
  readonly requests: ExtractRequest[];
  readonly spoken: string[];
  readonly handlers: { onSpeechStart?: () => void; onUtterance?: (audio: Float32Array, rate: number) => void };
  readonly phases: Phase[];
  hangSpeech: boolean;
}

function harness(options: { results?: ExtractionResult[]; open?: FormState | null; failSave?: boolean; transcriber?: Transcriber } = {}): Harness {
  const events: string[] = [];
  const requests: ExtractRequest[] = [];
  const spoken: string[] = [];
  let release: (() => void) | null = null;
  const h: Harness = {
    events,
    requests,
    spoken,
    handlers: {},
    phases: [],
    hangSpeech: false,
    deps: undefined as unknown as AgentDeps,
  };
  const store: LocalStore = {
    async saveState(state) {
      if (options.failSave) throw new Error("disk full");
      events.push(`save:${state.revision}`);
    },
    loadOpenSession: async () => options.open ?? null,
    async appendTurn(_id, turn) {
      events.push(`turn:${turn.role}:${turn.text}`);
    },
    async enqueueRecord(record) {
      events.push(`enqueue:${record.id}`);
    },
    async closeSession(id) {
      events.push(`close:${id}`);
    },
  };
  const voice: VoiceIO = {
    async start(handlers) {
      Object.assign(h.handlers, handlers);
      events.push("mic:start");
    },
    async speak(utterance) {
      events.push(`speak:${utterance.text}`);
      spoken.push(utterance.text);
      if (h.hangSpeech) await new Promise<void>((resolve) => (release = resolve));
    },
    stopSpeaking() {
      events.push("speak:stop");
      release?.();
      release = null;
    },
    async stop() {
      events.push("mic:stop");
    },
  };
  let clock = 0;
  Object.assign(h, {
    deps: {
      engine: standInEngine,
      store,
      sync: {
        async flushNow() {
          events.push("flush");
        },
      },
      voice,
      transcriber: options.transcriber ?? { name: "none", transcribe: () => Promise.reject(new Error("no audio expected")) },
      extractor: scriptedExtractor(options.results ?? [], requests),
      now: () => new Date(Date.UTC(2026, 10, 26, 0, 0, clock++)).toISOString(),
      newId: () => "s1",
    },
  });
  return h;
}

const nameAnswer: ExtractionResult = { intent: "answer", field: "full_name", value: { kind: "text", value: "सुनीता देवी" }, confidence: 0.9, heard: "सुनीता देवी" };
const ageAnswer: ExtractionResult = { intent: "answer", field: "age", value: { kind: "number", value: 24 }, confidence: 0.95, heard: "चौबीस" };

describe("turn controller (stand-in engine, store, voice)", () => {
  it("starts a session, saves it, speaks the first question and listens", async () => {
    const h = harness();
    const agent = createTurnController(h.deps);
    agent.subscribe(() => h.phases.push(agent.getSnapshot().phase));
    await agent.startNew();
    expect(h.events).toEqual(["save:0", "turn:agent:नाम?", "mic:start", "speak:नाम?"]);
    expect(h.phases).toContain("speaking");
    expect(agent.getSnapshot().phase).toBe("listening");
    expect(agent.getSnapshot().micAvailable).toBe(true);
    expect(agent.getSnapshot().visible).toEqual(["full_name", "age"]);
  });

  it("persists every turn before speaking and switches to confirm while a value is pending", async () => {
    const h = harness({ results: [nameAnswer, { intent: "confirm", accepted: true, heard: "हाँ" }] });
    const agent = createTurnController(h.deps);
    await agent.startNew();
    h.events.length = 0;

    await agent.submitText("  सुनीता देवी ");
    expect(h.requests[0]).toMatchObject({ sessionId: "s1", activeField: "full_name", awaiting: "answer", transcript: "सुनीता देवी", answered: {} });
    expect(h.events).toEqual(["save:1", "turn:speaker:सुनीता देवी", "turn:agent:सुनीता देवी सही है?", "speak:सुनीता देवी सही है?"]);
    expect(agent.getSnapshot().state?.pendingConfirm?.field).toBe("full_name");

    await agent.submitText("हाँ");
    expect(h.requests[1]).toMatchObject({ activeField: "full_name", awaiting: "confirm" });
    expect(h.requests[1]?.recentTurns.map((t) => t.role)).toEqual(["agent", "speaker", "agent"]);
    expect(agent.getSnapshot().state?.activeField).toBe("age");
    expect(agent.getSnapshot().lastAgentLine?.text).toBe("उम्र?");
    expect(agent.getSnapshot().heardVia).toBe("typed");
  });

  it("sends answered values once confirmed and closes out the session on completion", async () => {
    const h = harness({ results: [nameAnswer, { intent: "confirm", accepted: true, heard: "हाँ" }, ageAnswer] });
    const agent = createTurnController(h.deps);
    await agent.startNew();
    await agent.submitText("सुनीता देवी");
    await agent.submitText("हाँ");
    h.events.length = 0;

    await agent.submitText("चौबीस");
    expect(h.requests[2]?.answered).toEqual({ full_name: { kind: "text", value: "सुनीता देवी" } });
    expect(h.events).toEqual([
      "save:3",
      "turn:speaker:चौबीस",
      "turn:agent:ठीक है",
      "turn:agent:सब भर गया",
      "enqueue:rec-s1",
      "close:s1",
      "flush",
      "speak:ठीक है",
      "speak:सब भर गया",
      "mic:stop",
    ]);
    const snap = agent.getSnapshot();
    expect(snap.phase).toBe("done");
    expect(snap.record?.id).toBe("rec-s1");

    await agent.submitText("और कुछ");
    expect(h.requests).toHaveLength(3);
  });

  it("cancels the rest of the speech queue when speech starts during playback", async () => {
    const h = harness({ results: [nameAnswer, { intent: "confirm", accepted: true, heard: "हाँ" }] });
    const agent = createTurnController(h.deps);
    await agent.startNew();
    await agent.submitText("सुनीता देवी");
    h.hangSpeech = true;
    h.spoken.length = 0;

    const turn = agent.submitText("हाँ");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(agent.getSnapshot().phase).toBe("speaking");
    expect(h.spoken).toEqual(["ठीक है"]);

    h.handlers.onSpeechStart?.();
    expect(agent.getSnapshot().phase).toBe("listening");
    await turn;
    expect(h.spoken).toEqual(["ठीक है"]);
    expect(h.events).toContain("speak:stop");
    expect(agent.getSnapshot().phase).toBe("listening");
  });

  it("runs audio through the transcriber and walks the transcribing and extracting phases", async () => {
    const audioSeen: number[] = [];
    const transcriber: Transcriber = {
      name: "stand-in",
      async transcribe(audio, rate) {
        audioSeen.push(audio.length, rate);
        return { text: "सुनीता देवी", language: "hi", confidence: 0.8, provider: "vosk" };
      },
    };
    const h = harness({ results: [nameAnswer], transcriber });
    const agent = createTurnController(h.deps);
    await agent.startNew();
    agent.subscribe(() => h.phases.push(agent.getSnapshot().phase));

    h.handlers.onUtterance?.(new Float32Array(1600), 16000);
    await agent.submitText("");
    expect(audioSeen).toEqual([1600, 16000]);
    expect(h.phases.filter((p, i, all) => p !== all[i - 1])).toEqual(["transcribing", "extracting", "speaking", "listening"]);
    expect(agent.getSnapshot().heardVia).toBe("vosk");
    expect(agent.getSnapshot().lastTranscript).toBe("सुनीता देवी");
  });

  it("resumes an open session and re-asks the pending confirmation", async () => {
    const open: FormState = {
      sessionId: "old",
      startedAt: "2026-11-25T10:00:00.000Z",
      answers: {},
      pendingConfirm: { field: "full_name", candidate: { value: { kind: "text", value: "गीता" }, confidence: 0.7, confirmed: false, heard: "गीता" } },
      activeField: "full_name",
      revision: 4,
    };
    const h = harness({ open, results: [{ intent: "confirm", accepted: false, heard: "नहीं" }] });
    const agent = createTurnController(h.deps);
    await agent.load();
    expect(agent.getSnapshot()).toMatchObject({ phase: "idle", resumable: true, state: { sessionId: "old" } });

    await agent.resume();
    expect(h.spoken).toEqual(['"गीता", क्या यह सही है?']);
    await agent.submitText("नहीं");
    expect(h.requests[0]).toMatchObject({ sessionId: "old", awaiting: "confirm", activeField: "full_name" });
    expect(h.events).toContain("save:5");
  });

  it("keeps the old state and speaks nothing when extraction or saving fails", async () => {
    const h = harness({ results: [] });
    const agent = createTurnController(h.deps);
    await agent.startNew();
    h.spoken.length = 0;
    await agent.submitText("कुछ");
    expect(agent.getSnapshot()).toMatchObject({ phase: "listening", error: "no scripted result", state: { revision: 0 } });
    expect(h.spoken).toEqual([]);

    const failing = harness({ results: [nameAnswer] });
    const other = createTurnController({ ...failing.deps, store: { ...failing.deps.store, saveState: () => Promise.reject(new Error("disk full")) } });
    await other.startNew();
    expect(other.getSnapshot().error).toMatch(/could not start/);
  });

  it("keeps working from typed input when the mic cannot start", async () => {
    const h = harness({ results: [nameAnswer] });
    const agent = createTurnController({ ...h.deps, voice: { ...h.deps.voice, start: () => Promise.reject(new Error("denied")) } });
    await agent.startNew();
    expect(agent.getSnapshot()).toMatchObject({ phase: "listening", micAvailable: false });
    await agent.submitText("सुनीता देवी");
    expect(agent.getSnapshot().state?.pendingConfirm?.field).toBe("full_name");
  });

  it("only allows the declared phase transitions", () => {
    expect(canTransition("idle", "transcribing")).toBe(false);
    expect(canTransition("done", "listening")).toBe(false);
    expect(canTransition("speaking", "transcribing")).toBe(false);
    expect(canTransition("listening", "transcribing")).toBe(true);
    expect(canTransition("extracting", "done")).toBe(true);
  });
});
