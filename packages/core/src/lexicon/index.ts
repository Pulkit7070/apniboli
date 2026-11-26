import type { ExtractRequest, ExtractionResult, Extractor, FieldDef, FieldId, FieldValue } from "../contracts";
import { fieldDef } from "../schema";
import { parseLmp, todayIn, type Ymd } from "./dates";
import { collectPhoneDigits, findNumbers, toMobile } from "./numbers";
import {
  ANSWER_STANCE,
  COMPLICATION_PHRASES,
  CONFIRM_STANCE,
  CONTRACEPTION_PHRASES,
  CORRECTION_MARKERS,
  DANGER_SIGN_PHRASES,
  DONT_KNOW,
  FIELD_MENTIONS,
  NAME_FILLER,
  PLACE_STOPS,
  REPEAT,
  VILLAGE_FILLER,
  YES_CUES,
  ZERO_COUNT,
  type ChoiceTag,
  type Stance,
} from "./phrases";
import { normalize, prepare, skeleton, type Match, type PhraseTable, type Utterance } from "./text";

export { todayIn } from "./dates";

export interface RuleAnalysis {
  readonly result: ExtractionResult;
  readonly confidence: number;
}

export interface RuleExtractor extends Extractor {
  analyze(request: ExtractRequest, now?: Date): RuleAnalysis;
}

type Extracted = { readonly ok: true; readonly value: FieldValue; readonly confidence: number } | { readonly ok: false; readonly reason: string };

const fail = (reason: string): Extracted => ({ ok: false, reason });
const got = (value: FieldValue, confidence: number): Extracted => ({ ok: true, value, confidence });

const SYMPTOM_HINTS = new Set(
  ["dard", "dukh", "dukhta", "piraat", "pirata", "pain", "taklif", "takleef", "dikkat", "pareshani", "problem", "hil", "andhera", "दर्द", "तकलीफ", "दिक्कत"].map(
    (w) => skeleton(normalize(w)),
  ),
);

interface StanceRead {
  readonly value: boolean | null;
  readonly mixed: boolean;
  readonly weak: boolean;
}

function readStance(table: PhraseTable<Stance>, keys: readonly string[]): StanceRead {
  const matches = table.find(keys).filter((m, i, all) => {
    if (keys[m.start] === skeleton("ho") || keys[m.start] === "हो") return m.start === 0;
    const tagNa = m.tag === "no" && m.end - m.start === 1 && keys[m.start] === "na" && m.end === keys.length;
    return !(tagNa && all.slice(0, i).some((p) => p.tag === "yes"));
  });
  const strong = matches.filter((m) => m.tag !== "weak_yes");
  const last = strong.at(-1);
  if (last) return { value: last.tag === "yes", mixed: new Set(strong.map((m) => m.tag)).size > 1, weak: false };
  if (matches.length) return { value: true, mixed: false, weak: true };
  return { value: null, mixed: false, weak: false };
}

const unsure = (u: Utterance): boolean => DONT_KNOW.find(u.keys).length > 0;

function extractNumber(def: FieldDef, u: Utterance): Extracted {
  if (unsure(u)) return fail("speaker is not sure of the number");
  const min = def.min ?? -Infinity;
  const max = def.max ?? Infinity;
  const mentions = findNumbers(u.keys).filter((n) => n.value >= min && n.value <= max);
  const last = mentions.at(-1);
  if (!last) {
    if (min === 0 && ZERO_COUNT.find(u.keys).length) return got({ kind: "number", value: 0 }, 0.75);
    return fail(`no number between ${min} and ${max}`);
  }
  const distinct = new Set(mentions.map((n) => n.value)).size;
  return got({ kind: "number", value: last.value }, distinct > 1 ? 0.65 : last.spoken ? 0.8 : 0.85);
}

function extractYesNo(def: FieldDef, u: Utterance): Extracted {
  if (unsure(u)) return fail("speaker is not sure");
  const stance = readStance(ANSWER_STANCE, u.keys);
  const cue =
    def.id === "using_contraception"
      ? CONTRACEPTION_PHRASES.find(u.keys).some((m) => typeof m.tag === "object")
      : (YES_CUES[def.id]?.find(u.keys).length ?? 0) > 0;
  if (stance.value !== null && !stance.weak) return got({ kind: "yes_no", value: stance.value }, stance.mixed ? 0.7 : 0.85);
  if (stance.weak) return got({ kind: "yes_no", value: true }, cue ? 0.8 : 0.7);
  if (cue) return got({ kind: "yes_no", value: true }, 0.7);
  return fail("no yes or no heard");
}

function extractPhone(u: Utterance): Extracted {
  const { digits, spoken } = collectPhoneDigits(u.keys);
  const mobile = toMobile(digits);
  if (!mobile) return fail(digits ? `heard ${digits.length} digits, not a 10 digit mobile number` : "no digits heard");
  return got({ kind: "phone", value: mobile }, spoken ? 0.8 : 0.85);
}

const titleCase = (token: string): string => (/^[a-z]/i.test(token) ? token.charAt(0).toUpperCase() + token.slice(1).toLowerCase() : token);

function extractText(u: Utterance, filler: ReadonlySet<string>): Extracted {
  const mentioned = new Set(FIELD_MENTIONS.find(u.keys).flatMap((m) => Array.from({ length: m.end - m.start }, (_, k) => m.start + k)));
  const numbers = new Set(findNumbers(u.keys).flatMap((n) => Array.from({ length: n.end - n.start }, (_, k) => n.start + k)));
  const kept: string[] = [];
  for (let i = 0; i < u.keys.length; i++) {
    const key = u.keys[i] as string;
    if (PLACE_STOPS.has(key)) break;
    if (mentioned.has(i) || numbers.has(i) || filler.has(key)) continue;
    kept.push(titleCase(u.display[i] as string));
  }
  if (!kept.length) return fail("no name heard");
  if (kept.length > 4) return fail("too many words to be sure which are the name");
  return got({ kind: "text", value: kept.join(" ") }, 0.6);
}

interface ChoiceRead {
  readonly ids: readonly string[];
  readonly negated: boolean;
  readonly none: boolean;
  readonly leftoverHint: boolean;
}

function readChoices(table: PhraseTable<ChoiceTag>, keys: readonly string[]): ChoiceRead {
  const matches = table.find(keys);
  const picks = matches.filter((m): m is Match<{ readonly id: string }> => typeof m.tag === "object");
  const negs = matches.filter((m) => m.tag === "neg");
  const ids: string[] = [];
  let negated = false;
  let previousLedByNeg = true;
  picks.forEach((pick, i) => {
    const nextStart = picks[i + 1]?.start ?? keys.length;
    const after = negs.some((n) => n.start >= pick.end && n.start < Math.min(nextStart, pick.end + 3));
    const ledByNeg = negs.some((n) => n.end === pick.start);
    const before = ledByNeg && previousLedByNeg;
    previousLedByNeg = before;
    if (after || before) negated = true;
    else if (!ids.includes(pick.tag.id)) ids.push(pick.tag.id);
  });
  const covered = new Set(matches.flatMap((m) => Array.from({ length: m.end - m.start }, (_, k) => m.start + k)));
  const leftoverHint = keys.some((k, i) => !covered.has(i) && SYMPTOM_HINTS.has(k));
  return { ids, negated, none: matches.some((m) => m.tag === "none"), leftoverHint };
}

const MULTI_TABLES: Partial<Record<FieldId, PhraseTable<ChoiceTag>>> = {
  danger_signs: DANGER_SIGN_PHRASES,
  previous_complications: COMPLICATION_PHRASES,
};

function extractMulti(def: FieldDef, u: Utterance, confirming: boolean): Extracted {
  const table = MULTI_TABLES[def.id];
  if (!table) return fail(`no synonyms for ${def.id}`);
  const read = readChoices(table, u.keys);
  const order = (def.options ?? []).map((o) => o.id);
  if (read.ids.length) {
    const ids = [...read.ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return got({ kind: "multi_choice", value: ids }, read.negated || read.leftoverHint ? 0.65 : 0.8);
  }
  if (confirming) return fail("no option named");
  if (read.none) return got({ kind: "multi_choice", value: ["none"] }, read.leftoverHint ? 0.65 : 0.8);
  if (read.negated) return got({ kind: "multi_choice", value: ["none"] }, 0.65);
  if (readStance(ANSWER_STANCE, u.keys).value === false) return got({ kind: "multi_choice", value: ["none"] }, 0.75);
  return fail("no option named");
}

function extractChoice(u: Utterance): Extracted {
  const read = readChoices(CONTRACEPTION_PHRASES, u.keys);
  const last = read.ids.at(-1);
  if (!last) return fail("no method named");
  return got({ kind: "choice", value: last }, read.ids.length > 1 || read.negated ? 0.65 : 0.8);
}

function extractValue(def: FieldDef, u: Utterance, today: Ymd, confirming = false): Extracted {
  switch (def.kind) {
    case "number":
      return extractNumber(def, u);
    case "yes_no":
      return extractYesNo(def, u);
    case "phone":
      return extractPhone(u);
    case "date": {
      if (unsure(u)) return fail("speaker is not sure of the date");
      const parsed = parseLmp(u, today);
      if (!parsed) return fail("no date heard");
      return parsed.ok ? got({ kind: "date", value: parsed.date }, parsed.confidence) : fail(parsed.reason);
    }
    case "text":
      return extractText(u, def.id === "village" ? VILLAGE_FILLER : NAME_FILLER);
    case "choice":
      return extractChoice(u);
    case "multi_choice":
      return extractMulti(def, u, confirming);
  }
}

const CORRECTABLE = new Set(["number", "phone", "date", "text"]);

function crossFieldCorrection(u: Utterance, request: ExtractRequest, today: Ymd, heard: string): RuleAnalysis | null {
  const mentions = FIELD_MENTIONS.find(u.keys).filter((m) => m.tag !== request.activeField);
  if (!mentions.length) return null;
  const marked = CORRECTION_MARKERS.find(u.keys).length > 0;
  for (const mention of mentions.reverse()) {
    const def = fieldDef(mention.tag);
    if (!CORRECTABLE.has(def.kind)) continue;
    if (!marked && request.answered[mention.tag] === undefined) continue;
    const value = extractValue(def, u, today, true);
    if (value.ok) {
      const confidence = Math.min(value.confidence, 0.75);
      return { result: { intent: "correction", field: mention.tag, value: value.value, confidence, heard }, confidence };
    }
  }
  return null;
}

function confirmFlow(u: Utterance, request: ExtractRequest, today: Ymd, heard: string): RuleAnalysis {
  const def = fieldDef(request.activeField);
  const stance = readStance(CONFIRM_STANCE, u.keys);
  if (def.kind !== "yes_no" && stance.value !== true) {
    const value = extractValue(def, u, today, true);
    if (value.ok) {
      const confidence = Math.min(value.confidence, stance.value === false ? 0.75 : 0.6);
      return { result: { intent: "correction", field: def.id, value: value.value, confidence, heard }, confidence };
    }
  }
  if (stance.value !== null) {
    return { result: { intent: "confirm", accepted: stance.value, heard }, confidence: stance.mixed ? 0.65 : stance.weak ? 0.7 : 0.85 };
  }
  return { result: { intent: "unclear", heard, reason: "no yes or no heard while confirming" }, confidence: 0.3 };
}

function answerFlow(u: Utterance, request: ExtractRequest, today: Ymd, heard: string): RuleAnalysis {
  const def = fieldDef(request.activeField);
  const value = extractValue(def, u, today);
  if (!value.ok) return { result: { intent: "unclear", heard, reason: value.reason }, confidence: 0.3 };
  return { result: { intent: "answer", field: def.id, value: value.value, confidence: value.confidence, heard }, confidence: value.confidence };
}

export function analyze(request: ExtractRequest, now: Date = new Date()): RuleAnalysis {
  const heard = request.transcript.trim();
  const u = prepare(heard);
  if (!u.keys.length) return { result: { intent: "unclear", heard, reason: "empty transcript" }, confidence: 0.9 };
  if (REPEAT.find(u.keys).length && !findNumbers(u.keys).length) return { result: { intent: "repeat_request", heard }, confidence: 0.85 };
  const today = todayIn(now);
  const correction = crossFieldCorrection(u, request, today, heard);
  if (correction) return correction;
  return request.awaiting === "confirm" ? confirmFlow(u, request, today, heard) : answerFlow(u, request, today, heard);
}

export const ruleExtractor: RuleExtractor = {
  name: "rules",
  analyze,
  extract: async (request) => analyze(request).result,
};
