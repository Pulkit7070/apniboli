import { parseLmp, todayIn, formatYmd } from "../lexicon/dates";
import { collectPhoneDigits, findNumbers, toMobile } from "../lexicon/numbers";
import { ANSWER_STANCE, CONFIRM_STANCE, DONT_KNOW, type Stance } from "../lexicon/phrases";
import { normalize, prepare, skeleton, type PhraseTable } from "../lexicon/text";

const MULTIPLIERS = new Map<string, number>([
  ...["sau", "so", "सौ", "सो"].map((w) => [skeleton(normalize(w)), 100] as const),
  ...["hazar", "hazaar", "hajar", "hajaar", "thousand", "हजार", "हज़ार"].map((w) => [skeleton(normalize(w)), 1000] as const),
  ...["lakh", "lac", "lakhs", "लाख"].map((w) => [skeleton(normalize(w)), 100000] as const),
]);

export function spokenAmounts(keys: readonly string[]): number[] {
  const mentions = findNumbers(keys);
  const items: { start: number; end: number; value: number; scale: boolean }[] = [];
  for (let i = 0; i < keys.length; i++) {
    const scale = MULTIPLIERS.get(keys[i] as string);
    const mention = mentions.find((m) => m.start === i);
    if (scale !== undefined && (!mention || mention.end === i + 1)) items.push({ start: i, end: i + 1, value: scale, scale: true });
    else if (mention) {
      items.push({ start: mention.start, end: mention.end, value: mention.value, scale: false });
      i = mention.end - 1;
    }
  }
  const out: number[] = [];
  let total = 0;
  let current = 0;
  let open = false;
  let lastEnd = -1;
  const flush = () => {
    if (open) out.push(total + current);
    total = 0;
    current = 0;
    open = false;
  };
  for (const item of items) {
    if (open && item.start !== lastEnd) flush();
    if (item.scale) {
      current = (current || 1) * item.value;
      if (item.value >= 1000) {
        total += current;
        current = 0;
      }
    } else current += item.value;
    open = true;
    lastEnd = item.end;
  }
  flush();
  return out;
}

export type QuestionKind = "text" | "number" | "phone" | "yes_no" | "date" | "choice";

export interface FormQuestion {
  readonly id: string;
  readonly hi: string;
  readonly en: string;
  readonly kind: QuestionKind;
  readonly confirm: boolean;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly options?: readonly string[] | undefined;
  readonly entryId?: string | undefined;
}

export interface CustomForm {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly questions: readonly FormQuestion[];
  readonly googleFormUrl?: string | undefined;
}

export type AnswerValue = string | number | boolean;

export type ParsedAnswer =
  | { readonly ok: true; readonly value: AnswerValue; readonly display: string }
  | { readonly ok: false; readonly reason: string };

const fail = (reason: string): ParsedAnswer => ({ ok: false, reason });

function stance(table: PhraseTable<Stance>, keys: readonly string[]): boolean | null {
  const matches = table.find(keys);
  const strong = matches.filter((m) => m.tag !== "weak_yes").at(-1);
  if (strong) return strong.tag === "yes";
  return matches.length ? true : null;
}

export function readYesNo(transcript: string, confirming = false): boolean | null {
  const u = prepare(transcript);
  if (!u.keys.length) return null;
  return stance(confirming ? CONFIRM_STANCE : ANSWER_STANCE, u.keys);
}

const pad = (n: number) => String(n).padStart(2, "0");

function realDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function parseDate(raw: string, now: Date): ParsedAnswer {
  const norm = normalize(raw);
  const iso = norm.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dmy = norm.match(/(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})(?!\d)/);
  const found = iso ? realDate(+iso[1]!, +iso[2]!, +iso[3]!) : dmy ? realDate(dmy[3]!.length === 2 ? 2000 + +dmy[3]! : +dmy[3]!, +dmy[2]!, +dmy[1]!) : null;
  if (found) return { ok: true, value: found, display: found };
  const u = prepare(raw);
  if (u.keys.some((k) => k === "आज" || k === "aj")) {
    const today = formatYmd(todayIn(now));
    return { ok: true, value: today, display: today };
  }
  const past = parseLmp(u, todayIn(now));
  if (past?.ok) return { ok: true, value: past.date, display: past.date };
  return fail("no date heard");
}

function parseChoice(raw: string, options: readonly string[]): ParsedAnswer {
  if (!options.length) return fail("this question has no options");
  const u = prepare(raw);
  const said = ` ${u.keys.join(" ")} `;
  let best: { option: string; at: number } | null = null;
  for (const option of options) {
    const keys = prepare(option).keys;
    if (!keys.length) continue;
    const at = said.lastIndexOf(` ${keys.join(" ")} `);
    if (at >= 0 && (!best || at > best.at)) best = { option, at };
  }
  if (best) return { ok: true, value: best.option, display: best.option };
  const pick = findNumbers(u.keys).at(-1);
  if (pick && Number.isInteger(pick.value) && pick.value >= 1 && pick.value <= options.length) {
    const option = options[pick.value - 1] as string;
    return { ok: true, value: option, display: option };
  }
  return fail("none of the options was named");
}

export function parseAnswer(question: FormQuestion, transcript: string, now: Date = new Date()): ParsedAnswer {
  const raw = transcript.trim();
  if (!raw) return fail("nothing heard");
  const u = prepare(raw);
  if (question.kind !== "text" && DONT_KNOW.find(u.keys).length) return fail("speaker is not sure");
  switch (question.kind) {
    case "text":
      return { ok: true, value: raw.replace(/[।.]+$/u, "").trim(), display: raw.replace(/[।.]+$/u, "").trim() };
    case "number": {
      const min = question.min ?? -Infinity;
      const max = question.max ?? Infinity;
      const hit = spokenAmounts(u.keys).filter((n) => n >= min && n <= max).at(-1);
      if (hit === undefined) return fail(Number.isFinite(min) || Number.isFinite(max) ? `no number between ${question.min ?? "any"} and ${question.max ?? "any"}` : "no number heard");
      return { ok: true, value: hit, display: hit.toLocaleString("en-IN") };
    }
    case "phone": {
      const mobile = toMobile(collectPhoneDigits(u.keys).digits);
      if (!mobile) return fail("not a 10 digit mobile number");
      return { ok: true, value: mobile, display: `${mobile.slice(0, 5)} ${mobile.slice(5)}` };
    }
    case "yes_no": {
      const value = stance(ANSWER_STANCE, u.keys);
      if (value === null) return fail("no yes or no heard");
      return { ok: true, value, display: value ? "Yes" : "No" };
    }
    case "date":
      return parseDate(raw, now);
    case "choice":
      return parseChoice(raw, question.options ?? []);
  }
}

export function formSummary(form: CustomForm, answers: Readonly<Record<string, { display: string }>>): string {
  const lines = form.questions
    .filter((q) => answers[q.id])
    .map((q) => `${q.en}: ${answers[q.id]!.display}`);
  return [`*${form.name}*`, ...lines, "", "Sent from Apni Boli"].join("\n");
}

export function firstPhone(form: CustomForm, answers: Readonly<Record<string, { value: AnswerValue }>>): string | null {
  const q = form.questions.find((x) => x.kind === "phone" && typeof answers[x.id]?.value === "string");
  return q ? (answers[q.id]!.value as string) : null;
}

export function shareLinks(text: string, phone: string | null): { whatsapp: string; sms: string } {
  const digits = (phone ?? "").replace(/\D/g, "");
  const intl = digits.length === 10 ? `91${digits}` : digits;
  const body = encodeURIComponent(text);
  return {
    whatsapp: intl ? `https://wa.me/${intl}?text=${body}` : `https://wa.me/?text=${body}`,
    sms: `sms:${intl ? `+${intl}` : ""}?&body=${body}`,
  };
}


export * from "./profile";
export * from "./gform";
