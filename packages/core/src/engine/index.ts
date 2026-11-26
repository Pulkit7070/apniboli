import type {
  CapturedField,
  ExtractionResult,
  FieldDef,
  FieldId,
  FieldValue,
  FormEngine,
  FormState,
  Transition,
  Utterance,
} from "../contracts";
import { FIELDS, fieldDef } from "../schema";
import { say } from "./speech";
import { validate } from "./validate";

type Answers = FormState["answers"];
type Pending = FormState["pendingConfirm"];

const CONFIDENT = 0.85;

function visibleIds(answers: Answers): ReadonlySet<FieldId> {
  const memo = new Map<FieldId, boolean>();
  const isVisible = (def: FieldDef): boolean => {
    const known = memo.get(def.id);
    if (known !== undefined) return known;
    const rule = def.showIf;
    const parent = rule ? answers[rule.field] : undefined;
    const shown =
      !rule ||
      (isVisible(fieldDef(rule.field)) &&
        parent !== undefined &&
        (parent.value.kind === "yes_no" || parent.value.kind === "choice") &&
        parent.value.value === rule.equals);
    memo.set(def.id, shown);
    return shown;
  };
  return new Set(FIELDS.filter(isVisible).map((f) => f.id));
}

function firstOpen(answers: Answers): FieldId | null {
  const visible = visibleIds(answers);
  return FIELDS.find((f) => visible.has(f.id) && !answers[f.id])?.id ?? null;
}

function settle(state: FormState, answers: Answers, pendingConfirm: Pending): { state: FormState; dropped: FieldId[] } {
  const visible = visibleIds(answers);
  const kept: Partial<Record<FieldId, CapturedField>> = {};
  const dropped: FieldId[] = [];
  for (const { id } of FIELDS) {
    const captured = answers[id];
    if (!captured) continue;
    if (visible.has(id)) kept[id] = captured;
    else dropped.push(id);
  }
  return {
    state: { ...state, answers: kept, pendingConfirm, activeField: firstOpen(kept), revision: state.revision + 1 },
    dropped,
  };
}

function captured(state: FormState): (readonly [FieldId, FieldValue])[] {
  const visible = visibleIds(state.answers);
  return FIELDS.flatMap(({ id }) => {
    const c = state.answers[id];
    return c && visible.has(id) ? [[id, c.value] as const] : [];
  });
}

function summary(state: FormState): Utterance {
  return say.summary(captured(state));
}

function prompt(state: FormState): Utterance {
  if (state.pendingConfirm) return say.confirm(state.pendingConfirm.field, state.pendingConfirm.candidate.value);
  if (state.activeField) return say.question(state.activeField);
  return summary(state);
}

function commit(state: FormState, field: FieldId, candidate: CapturedField): Transition {
  const previous = state.answers[field];
  const { state: next, dropped } = settle(state, { ...state.answers, [field]: candidate }, null);
  const ack = previous ? say.changed(field, candidate.value, dropped) : say.accepted(field, candidate.value);
  return { state: next, say: [ack, prompt(next)] };
}

function needsConfirm(def: FieldDef, confidence: number): boolean {
  return def.alwaysConfirm || def.kind === "phone" || def.kind === "date" || def.id === "full_name" || confidence < CONFIDENT;
}

function offer(state: FormState, field: FieldId, value: FieldValue, confidence: number, heard: string): Transition {
  const pending = state.pendingConfirm;
  if (pending && pending.field !== field) {
    return { state, say: [say.confirmFirst(pending.field, pending.candidate.value)] };
  }
  if (!visibleIds(state.answers).has(field)) return { state, say: [say.notApplicable(prompt(state).text)] };
  const def = fieldDef(field);
  const checked = validate(def, value, state.startedAt);
  if (!checked.ok) return { state, say: [say.invalid(checked.reason, field)] };
  if (!needsConfirm(def, confidence)) {
    const cleared = pending ? { ...state, pendingConfirm: null } : state;
    return commit(cleared, field, { value: checked.value, confidence, confirmed: false, heard });
  }
  const candidate: CapturedField = { value: checked.value, confidence, confirmed: false, heard };
  const next: FormState = { ...state, pendingConfirm: { field, candidate }, revision: state.revision + 1 };
  return { state: next, say: [prompt(next)] };
}

function confirm(state: FormState, accepted: boolean): Transition {
  const pending = state.pendingConfirm;
  if (!pending) return { state, say: [prompt(state)] };
  if (accepted) return commit({ ...state, pendingConfirm: null }, pending.field, { ...pending.candidate, confirmed: true });
  const next: FormState = { ...state, pendingConfirm: null, revision: state.revision + 1 };
  return { state: next, say: [say.rejected(pending.field)] };
}

function unclear(state: FormState): Transition {
  const pending = state.pendingConfirm;
  if (pending) return { state, say: [say.confirmAgain(pending.field, pending.candidate.value)] };
  if (state.activeField) return { state, say: [say.simpler(state.activeField)] };
  return { state, say: [say.done()] };
}

function apply(state: FormState, result: ExtractionResult): Transition {
  switch (result.intent) {
    case "answer":
    case "correction":
      return offer(state, result.field, result.value, result.confidence, result.heard);
    case "confirm":
      return confirm(state, result.accepted);
    case "repeat_request":
      return { state, say: [prompt(state)] };
    case "unclear":
      return unclear(state);
  }
}

export const engine: FormEngine = {
  start: (sessionId, now) => {
    const state: FormState = {
      sessionId,
      startedAt: now,
      answers: {},
      pendingConfirm: null,
      activeField: firstOpen({}),
      revision: 0,
    };
    return { state, say: [say.greeting(), prompt(state)] };
  },
  visibleFields: (state) => {
    const visible = visibleIds(state.answers);
    return FIELDS.filter((f) => visible.has(f.id));
  },
  apply,
  isComplete: (state) => state.pendingConfirm === null && firstOpen(state.answers) === null,
  summary,
  toRecord: (state, now) => ({
    id: `reg-${state.sessionId}`,
    sessionId: state.sessionId,
    capturedAt: now,
    revision: state.revision,
    fields: Object.fromEntries(captured(state)),
  }),
};
