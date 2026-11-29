import { parseLmp, todayIn, formatYmd } from "../lexicon/dates";
import { collectPhoneDigits, findNumbers, toMobile } from "../lexicon/numbers";
import { ANSWER_STANCE, CONFIRM_STANCE, DONT_KNOW, type Stance } from "../lexicon/phrases";
import { normalize, prepare, skeleton, type PhraseTable } from "../lexicon/text";
import { PROFILE_FIELDS, profileKeyFor } from "./profile";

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

const MERGED_YES = new Set(["हाजी", "हांजी", "हाथ", "हा", "हान", "haji", "hanji", "hanjee", "han"].map((w) => skeleton(normalize(w))));

function stance(table: PhraseTable<Stance>, keys: readonly string[]): boolean | null {
  const matches = table.find(keys);
  const strong = matches.filter((m) => m.tag !== "weak_yes").at(-1);
  if (strong) return strong.tag === "yes";
  if (matches.length) return true;
  if (keys.length <= 2 && MERGED_YES.has(keys[0] as string)) return true;
  return null;
}

const OPTION_GROUPS: readonly (readonly string[])[] = [
  ["Farmer", "Kisan", "किसान", "खेती", "किसानी", "kheti"],
  ["Shopkeeper", "दुकानदार", "दुकान", "dukandar", "dukaan"],
  ["Labourer", "Laborer", "मज़दूर", "मजदूर", "मज़दूरी", "मजदूरी", "majdoor", "mazdoor"],
  ["Student", "छात्र", "छात्रा", "विद्यार्थी", "पढ़ाई"],
  ["Housewife", "Homemaker", "गृहिणी", "घर का काम"],
  ["Self-employed", "Self employed", "अपना काम", "स्वरोज़गार", "स्वरोजगार"],
  ["Government job", "सरकारी नौकरी", "सरकारी"],
  ["Private job", "प्राइवेट नौकरी", "प्राइवेट"],
  ["Unemployed", "बेरोज़गार", "बेरोजगार"],
  ["Male", "Man", "पुरुष", "आदमी", "लड़का", "mard"],
  ["Female", "Woman", "महिला", "औरत", "स्त्री", "लड़की"],
  ["Married", "शादीशुदा", "विवाहित", "शादी हो गई"],
  ["Unmarried", "Single", "अविवाहित", "कुंवारा", "कुंवारी"],
  ["Widow", "Widowed", "विधवा"],
  ["Wheat", "गेहूं", "गेहूँ", "gehun"],
  ["Rice", "Paddy", "धान", "चावल", "dhaan"],
  ["Sugarcane", "गन्ना", "ganna"],
  ["Potato", "आलू", "aloo"],
  ["Maize", "Corn", "मक्का", "makka"],
  ["Mustard", "सरसों", "sarson"],
  ["General", "सामान्य", "जनरल"],
  ["OBC", "ओबीसी", "पिछड़ा वर्ग"],
  ["SC", "एससी", "अनुसूचित जाति"],
  ["ST", "एसटी", "अनुसूचित जनजाति"],
];

const keyOf = (text: string) => prepare(text).keys.join(" ");

function optionPhrases(option: string): string[] {
  const own = keyOf(option);
  const group = OPTION_GROUPS.find((g) => g.some((label) => keyOf(label) === own));
  return [...new Set([own, ...(group ?? []).map(keyOf)])].filter(Boolean);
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
    for (const phrase of optionPhrases(option)) {
      const at = said.lastIndexOf(` ${phrase} `);
      if (at >= 0 && (!best || at > best.at)) best = { option, at };
    }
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

const CORRECTION_WORDS = /(^|\s)(नहीं|नही|गलत|ग़लत|बदलो|बदल दो|सही करो|change|galat|nahi|nahin|actually|असल में|है|hai|मेरा|मेरी|मेरे|का नाम|नाम|लिखो|लिख दो|कर दो|करो)(?=\s|$|[,।.])/giu;

export interface FormCorrection {
  readonly questionId: string;
  readonly value: AnswerValue;
  readonly display: string;
}

export function findCorrection(questions: readonly FormQuestion[], answered: Readonly<Record<string, unknown>>, transcript: string, currentId: string | null, now: Date = new Date()): FormCorrection | null {
  const ordered = [...questions].sort((a, b) => Number(profileKeyFor(a) === "name") - Number(profileKeyFor(b) === "name"));
  for (const q of ordered) {
    if (q.id === currentId || !(q.id in answered)) continue;
    const key = profileKeyFor(q);
    const field = key ? PROFILE_FIELDS.find((f) => f.key === key) : undefined;
    const labelWords = `${q.en} ${q.hi}`.split(/[\s?,.()/।]+/).filter((w) => [...w].length >= 4 && !/^(what|your|have|does|which|kitne|kitna|क्या|आपका|आपकी|कितने|कितनी)$/i.test(w));
    const pattern = field?.match ?? (labelWords.length ? new RegExp(labelWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "iu") : null);
    if (!pattern || !pattern.test(transcript)) continue;
    const rest = transcript.replace(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`), " ").replace(CORRECTION_WORDS, " ").replace(/[,।.]/g, " ").replace(/\s+/g, " ").trim();
    if (!rest) continue;
    const parsed = parseAnswer(q, rest, now);
    if (parsed.ok) return { questionId: q.id, value: parsed.value, display: parsed.display };
  }
  return null;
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
export * from "./idcard";

export const PHONE_WORDS: readonly string[] = ["शून्य", "जीरो", "ज़ीरो", "एक", "दो", "तीन", "चार", "पाँच", "पांच", "छह", "छः", "सात", "आठ", "नौ", "डबल", "ट्रिपल", "मेरा", "नंबर", "है", "मोबाइल"];

export function speechHints(question: FormQuestion | undefined, confirming: boolean): { words?: readonly string[] } | undefined {
  return question?.kind === "phone" && !confirming ? { words: PHONE_WORDS } : undefined;
}

export function spokenDigits(text: string): string {
  return collectPhoneDigits(prepare(text).keys).digits;
}
