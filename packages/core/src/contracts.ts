export type Lang = "hi-IN" | "en-IN";

export type FieldId =
  | "full_name"
  | "age"
  | "phone"
  | "village"
  | "is_pregnant"
  | "lmp_date"
  | "prior_pregnancies"
  | "prior_live_births"
  | "hb_level"
  | "danger_signs"
  | "previous_complications"
  | "jsy_bank_account"
  | "using_contraception"
  | "contraception_method"
  | "wants_pregnancy_next_year";

export type FieldKind = "text" | "number" | "phone" | "date" | "yes_no" | "choice" | "multi_choice";

export interface ChoiceOption {
  readonly id: string;
  readonly label: { readonly hi: string; readonly en: string };
}

export type FieldValue =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "phone"; readonly value: string }
  | { readonly kind: "date"; readonly value: string }
  | { readonly kind: "yes_no"; readonly value: boolean }
  | { readonly kind: "choice"; readonly value: string }
  | { readonly kind: "multi_choice"; readonly value: readonly string[] };

export interface ShowIf {
  readonly field: FieldId;
  readonly equals: boolean | string;
}

export interface FieldDef {
  readonly id: FieldId;
  readonly kind: FieldKind;
  readonly question: { readonly hi: string; readonly en: string };
  readonly options?: readonly ChoiceOption[];
  readonly min?: number;
  readonly max?: number;
  readonly alwaysConfirm: boolean;
  readonly showIf?: ShowIf;
}

export interface TurnContext {
  readonly role: "agent" | "speaker";
  readonly text: string;
}

export interface ExtractRequest {
  readonly sessionId: string;
  readonly activeField: FieldId;
  readonly awaiting: "answer" | "confirm";
  readonly transcript: string;
  readonly answered: Partial<Record<FieldId, FieldValue>>;
  readonly recentTurns: readonly TurnContext[];
}

export type ExtractionResult =
  | {
      readonly intent: "answer";
      readonly field: FieldId;
      readonly value: FieldValue;
      readonly confidence: number;
      readonly heard: string;
    }
  | {
      readonly intent: "correction";
      readonly field: FieldId;
      readonly value: FieldValue;
      readonly confidence: number;
      readonly heard: string;
    }
  | { readonly intent: "confirm"; readonly accepted: boolean; readonly heard: string }
  | { readonly intent: "repeat_request"; readonly heard: string }
  | { readonly intent: "unclear"; readonly heard: string; readonly reason: string };

export interface Utterance {
  readonly text: string;
  readonly lang: Lang;
  readonly purpose: "question" | "affirmation" | "confirm" | "reprompt" | "summary" | "status";
}

export interface CapturedField {
  readonly value: FieldValue;
  readonly confidence: number;
  readonly confirmed: boolean;
  readonly heard: string;
}

export interface FormState {
  readonly sessionId: string;
  readonly startedAt: string;
  readonly answers: Partial<Record<FieldId, CapturedField>>;
  readonly pendingConfirm: { readonly field: FieldId; readonly candidate: CapturedField } | null;
  readonly activeField: FieldId | null;
  readonly revision: number;
}

export interface Transition {
  readonly state: FormState;
  readonly say: readonly Utterance[];
}

export interface RegistrationRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly capturedAt: string;
  readonly revision: number;
  readonly fields: Partial<Record<FieldId, FieldValue>>;
}

export interface SttResult {
  readonly text: string;
  readonly language: string | null;
  readonly confidence: number | null;
  readonly provider: string;
}

export interface TtsRequest {
  readonly text: string;
  readonly lang: Lang;
}

export type SyncResponse =
  | { readonly status: "saved"; readonly recordId: string; readonly portalRef: string; readonly revision: number }
  | { readonly status: "stale"; readonly recordId: string; readonly serverRevision: number };

export type SyncStatus =
  | { readonly kind: "idle"; readonly pending: number }
  | { readonly kind: "syncing"; readonly pending: number }
  | { readonly kind: "offline"; readonly pending: number }
  | { readonly kind: "saved"; readonly recordId: string; readonly portalRef: string; readonly pending: number }
  | { readonly kind: "error"; readonly message: string; readonly pending: number };

export interface Transcriber {
  readonly name: string;
  transcribe(audio: Float32Array, sampleRate: number, hints?: { readonly words?: readonly string[] }): Promise<SttResult>;
}

export interface Extractor {
  readonly name: string;
  extract(request: ExtractRequest): Promise<ExtractionResult>;
}

export interface VoiceIO {
  start(handlers: {
    readonly onSpeechStart: () => void;
    readonly onUtterance: (audio: Float32Array, sampleRate: number) => void;
  }): Promise<void>;
  speak(utterance: Utterance): Promise<void>;
  stopSpeaking(): void;
  stop(): Promise<void>;
}

export interface LocalStore {
  saveState(state: FormState): Promise<void>;
  loadOpenSession(): Promise<FormState | null>;
  appendTurn(sessionId: string, turn: TurnContext & { readonly at: string }): Promise<void>;
  enqueueRecord(record: RegistrationRecord): Promise<void>;
  closeSession(sessionId: string): Promise<void>;
}

export interface SyncQueue {
  start(): void;
  stop(): void;
  flushNow(): Promise<void>;
  subscribe(listener: (status: SyncStatus) => void): () => void;
}

export const API = {
  stt: "/api/stt",
  tts: "/api/tts",
  extract: "/api/extract",
  records: "/api/records",
  health: "/api/health",
  gform: "/api/gform",
  gsubmit: "/api/gsubmit",
} as const;

export interface FormEngine {
  start(sessionId: string, now: string): Transition;
  visibleFields(state: FormState): readonly FieldDef[];
  apply(state: FormState, result: ExtractionResult): Transition;
  isComplete(state: FormState): boolean;
  summary(state: FormState): Utterance;
  toRecord(state: FormState, now: string): RegistrationRecord;
}
