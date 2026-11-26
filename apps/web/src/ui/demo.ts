import {
  FIELDS,
  fieldDef,
  type CapturedField,
  type ExtractionResult,
  type Extractor,
  type FieldDef,
  type FieldId,
  type FieldValue,
  type FormEngine,
  type FormState,
  type LocalStore,
  type RegistrationRecord,
  type SyncQueue,
  type SyncStatus,
  type Utterance,
  type VoiceIO,
} from "@apniboli/core";
import { createTurnController, type AgentRuntime } from "../agent";
import { FIELD_LABELS, formatValue } from "./format";

const hi = (text: string, purpose: Utterance["purpose"]): Utterance => ({ text, lang: "hi-IN", purpose });

function visible(state: FormState): FieldDef[] {
  return FIELDS.filter((f) => !f.showIf || state.answers[f.showIf.field]?.value.value === f.showIf.equals);
}

function nextField(state: FormState): FieldId | null {
  return visible(state).find((f) => !state.answers[f.id])?.id ?? null;
}

function advance(state: FormState, answers: FormState["answers"], lead: Utterance[]): { state: FormState; say: Utterance[] } {
  const draft: FormState = { ...state, answers, pendingConfirm: null, revision: state.revision + 1 };
  const activeField = nextField(draft);
  const next = { ...draft, activeField };
  return { state: next, say: activeField ? [...lead, hi(fieldDef(activeField).question.hi, "question")] : lead };
}

const demoEngine: FormEngine = {
  start: (sessionId, now) => {
    const state: FormState = { sessionId, startedAt: now, answers: {}, pendingConfirm: null, activeField: "full_name", revision: 0 };
    return { state, say: [hi("नमस्ते, नया पंजीकरण शुरू करते हैं।", "status"), hi(fieldDef("full_name").question.hi, "question")] };
  },
  visibleFields: visible,
  apply(state, result) {
    const active = state.pendingConfirm?.field ?? state.activeField;
    switch (result.intent) {
      case "answer":
      case "correction": {
        const captured: CapturedField = { value: result.value, confidence: result.confidence, confirmed: false, heard: result.heard };
        const shown = formatValue(result.field, result.value).hi;
        if (fieldDef(result.field).alwaysConfirm || result.confidence < 0.6) {
          return { state: { ...state, pendingConfirm: { field: result.field, candidate: captured }, revision: state.revision + 1 }, say: [hi(`${FIELD_LABELS[result.field].hi}: ${shown}। क्या यह सही है?`, "confirm")] };
        }
        return advance(state, { ...state.answers, [result.field]: captured }, [hi(`ठीक है, ${shown}।`, "affirmation")]);
      }
      case "confirm": {
        if (!state.pendingConfirm) return { state, say: [] };
        const { field, candidate } = state.pendingConfirm;
        if (result.accepted) return advance(state, { ...state.answers, [field]: { ...candidate, confirmed: true } }, [hi("ठीक है, लिख लिया।", "affirmation")]);
        return { state: { ...state, pendingConfirm: null, revision: state.revision + 1 }, say: [hi(`माफ़ कीजिए। ${fieldDef(field).question.hi}`, "reprompt")] };
      }
      case "repeat_request":
        return { state, say: active ? [hi(fieldDef(active).question.hi, "question")] : [] };
      case "unclear":
        return { state, say: [hi(`समझ नहीं आया। ${active ? fieldDef(active).question.hi : ""}`, "reprompt")] };
    }
  },
  isComplete: (state) => !state.pendingConfirm && nextField(state) === null,
  summary: (state) => {
    const name = state.answers.full_name ? formatValue("full_name", state.answers.full_name.value).hi : "";
    return hi(`पंजीकरण पूरा हुआ। ${name} की जानकारी सुरक्षित है।`, "summary");
  },
  toRecord: (state, now): RegistrationRecord => {
    const fields: Partial<Record<FieldId, FieldValue>> = {};
    for (const f of visible(state)) {
      const captured = state.answers[f.id];
      if (captured) fields[f.id] = captured.value;
    }
    return { id: `rec-${state.sessionId}`, sessionId: state.sessionId, capturedAt: now, revision: state.revision, fields };
  },
};

const YES_WORDS = ["हाँ", "हां", "हा", "जी", "सही", "haan", "han", "yes", "ha"];
const NO_WORDS = ["नहीं", "नही", "ना", "गलत", "nahi", "no"];

function yesNo(text: string): boolean | null {
  const words = text.toLowerCase().split(/[\s,।.!?]+/);
  if (words.some((w) => NO_WORDS.includes(w))) return false;
  if (words.some((w) => YES_WORDS.includes(w))) return true;
  return null;
}

function digits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/[^0-9.]/g, "");
}

function parseDate(text: string): string | null {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return iso[0];
  const dmy = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);
  return dmy ? `${dmy[3]}-${dmy[2]?.padStart(2, "0")}-${dmy[1]?.padStart(2, "0")}` : null;
}

function matchOptions(field: FieldId, text: string): string[] {
  const lower = text.toLowerCase();
  return (fieldDef(field).options ?? []).filter((o) => lower.includes(o.label.hi) || lower.includes(o.label.en.toLowerCase()) || lower.includes(o.id)).map((o) => o.id);
}

function parseValue(field: FieldId, text: string): FieldValue | null {
  const def = fieldDef(field);
  switch (def.kind) {
    case "text":
      return { kind: "text", value: text };
    case "number": {
      const n = Number.parseFloat(digits(text));
      return Number.isFinite(n) ? { kind: "number", value: n } : null;
    }
    case "phone": {
      const d = digits(text).replace(".", "");
      return d.length === 10 ? { kind: "phone", value: d } : null;
    }
    case "date": {
      const date = parseDate(text);
      return date ? { kind: "date", value: date } : null;
    }
    case "yes_no": {
      const v = yesNo(text);
      return v === null ? null : { kind: "yes_no", value: v };
    }
    case "choice": {
      const [first] = matchOptions(field, text);
      return first ? { kind: "choice", value: first } : null;
    }
    case "multi_choice": {
      const ids = matchOptions(field, text);
      if (ids.length) return { kind: "multi_choice", value: ids };
      return yesNo(text) === false ? { kind: "multi_choice", value: ["none"] } : null;
    }
  }
}

const demoExtractor: Extractor = {
  name: "demo-rules",
  async extract(request): Promise<ExtractionResult> {
    const heard = request.transcript;
    if (/फिर से|दोबारा|repeat/i.test(heard)) return { intent: "repeat_request", heard };
    if (request.awaiting === "confirm") {
      const accepted = yesNo(heard);
      return accepted === null ? { intent: "unclear", heard, reason: "not yes or no" } : { intent: "confirm", accepted, heard };
    }
    const value = parseValue(request.activeField, heard);
    if (!value) return { intent: "unclear", heard, reason: "could not parse" };
    const confidence = fieldDef(request.activeField).kind === "text" ? 0.72 : 0.91;
    return { intent: "answer", field: request.activeField, value, confidence, heard };
  },
};

function demoVoice(): VoiceIO {
  let stopCurrent: (() => void) | null = null;
  return {
    start: async () => undefined,
    speak: (utterance) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(done, Math.min(500 + utterance.text.length * 45, 3500));
        function done() {
          clearTimeout(timer);
          stopCurrent = null;
          resolve();
        }
        stopCurrent = done;
      }),
    stopSpeaking: () => stopCurrent?.(),
    stop: async () => undefined,
  };
}

function demoStore(seed: FormState | null, onEnqueue: (record: RegistrationRecord) => void): LocalStore {
  const states = new Map<string, FormState>();
  const closed = new Set<string>();
  if (seed) states.set(seed.sessionId, seed);
  return {
    saveState: async (state) => void states.set(state.sessionId, state),
    loadOpenSession: async () => [...states.values()].reverse().find((s) => !closed.has(s.sessionId)) ?? null,
    appendTurn: async () => undefined,
    enqueueRecord: async (record) => onEnqueue(record),
    closeSession: async (id) => void closed.add(id),
  };
}

function demoSync(): SyncQueue & { add(record: RegistrationRecord): void } {
  const listeners = new Set<(status: SyncStatus) => void>();
  const queue: RegistrationRecord[] = [];
  let status: SyncStatus = { kind: "idle", pending: 0 };
  const emit = (next: SyncStatus) => {
    status = next;
    for (const l of listeners) l(status);
  };
  const flushNow = async () => {
    if (!queue.length) return;
    if (!navigator.onLine) return emit({ kind: "offline", pending: queue.length });
    emit({ kind: "syncing", pending: queue.length });
    await new Promise((r) => setTimeout(r, 1500));
    const record = queue.shift();
    if (record) emit({ kind: "saved", recordId: record.id, portalRef: `RCH-${record.id.slice(-6).toUpperCase()}`, pending: queue.length });
  };
  const onOnline = () => void flushNow();
  return {
    add(record) {
      queue.push(record);
      emit({ kind: navigator.onLine ? "idle" : "offline", pending: queue.length });
    },
    start: () => window.addEventListener("online", onOnline),
    stop: () => window.removeEventListener("online", onOnline),
    flushNow,
    subscribe(listener) {
      listeners.add(listener);
      listener(status);
      return () => listeners.delete(listener);
    },
  };
}

const captured = (value: FieldValue, confidence: number, confirmed: boolean, heard: string): CapturedField => ({ value, confidence, confirmed, heard });

export const DEMO_OPEN_SESSION: FormState = {
  sessionId: "demo-0427",
  startedAt: "2026-11-26T09:12:00.000Z",
  answers: {
    full_name: captured({ kind: "text", value: "सुनीता देवी" }, 0.9, true, "सुनीता देवी"),
    age: captured({ kind: "number", value: 24 }, 0.93, false, "चौबीस साल"),
    phone: captured({ kind: "phone", value: "9876543210" }, 0.88, true, "नौ आठ सात छह पाँच चार तीन दो एक शून्य"),
    village: captured({ kind: "text", value: "बसंतपुर" }, 0.62, false, "बसंतपुर टोला"),
    is_pregnant: captured({ kind: "yes_no", value: true }, 0.95, false, "हाँ, चौथा महीना चल रहा है"),
  },
  pendingConfirm: { field: "lmp_date", candidate: captured({ kind: "date", value: "2026-08-14" }, 0.7, false, "अगस्त की चौदह तारीख") },
  activeField: "lmp_date",
  revision: 7,
};

export function createDemoRuntime(mode: string): AgentRuntime {
  const sync = demoSync();
  const store = demoStore(mode === "resume" ? DEMO_OPEN_SESSION : null, (record) => sync.add(record));
  let n = 0;
  const controller = createTurnController({
    engine: demoEngine,
    store,
    sync,
    voice: demoVoice(),
    transcriber: { name: "demo", transcribe: () => Promise.reject(new Error("no mic in demo")) },
    extractor: demoExtractor,
    now: () => new Date().toISOString(),
    newId: () => `demo-${Date.now().toString(36)}-${n++}`,
  });
  return { controller, sync };
}
