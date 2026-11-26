import { findNumbers, type NumberMention } from "./numbers";
import { phraseTable, type Utterance } from "./text";

export interface Ymd {
  readonly y: number;
  readonly m: number;
  readonly d: number;
}

type Unit = "day" | "week" | "month";

const UNITS = phraseTable<Unit>([
  ["day", ["din", "dino", "dinon", "dina", "roj", "divas", "day", "days", "दिन", "दिनों"]],
  ["week", ["hafta", "hafte", "hafton", "hapta", "hapte", "saptah", "week", "weeks", "हफ्ता", "हफ्ते", "हफ़्ता", "सप्ताह"]],
  ["month", ["mahina", "mahine", "mahino", "mahinon", "mahinwa", "mahinva", "month", "months", "महीना", "महीने", "महिना", "महिने"]],
]);

const MONTHS = phraseTable<number>([
  [1, ["january", "janvari", "janwari", "janauri", "jan", "जनवरी"]],
  [2, ["february", "febuary", "farvari", "farwari", "faravari", "feb", "फरवरी"]],
  [3, ["march", "marach", "maarch", "मार्च"]],
  [4, ["april", "aprail", "aprel", "apr", "अप्रैल"]],
  [5, ["may", "mai", "मई"]],
  [6, ["june", "joon", "jun", "जून"]],
  [7, ["july", "julai", "जुलाई"]],
  [8, ["august", "agast", "agust", "aug", "अगस्त"]],
  [9, ["september", "sitambar", "sitamber", "sept", "sep", "सितंबर", "सितम्बर"]],
  [10, ["october", "aktubar", "aktoobar", "oktober", "oct", "अक्टूबर", "अक्तूबर"]],
  [11, ["november", "navambar", "navamber", "nov", "नवंबर", "नवम्बर"]],
  [12, ["december", "disambar", "disamber", "dec", "दिसंबर", "दिसम्बर"]],
]);

const MONTH_REFS = phraseTable<number>([
  [-1, ["pichhle mahine", "pichhla mahina", "pichle mahine", "pichla mahina", "pichhle mahina", "pichhla mahine", "pichhla mahinwa", "last month", "पिछले महीने", "पिछला महीना"]],
  [0, ["is mahine", "isi mahine", "is mahina", "ehi mahina", "ehi mahine", "this month", "इस महीने", "इसी महीने"]],
]);

const LAST = phraseTable<true>([[true, ["pichhle", "pichhla", "pichle", "pichla", "last", "पिछले", "पिछला"]]]);
const TARIKH = phraseTable<true>([[true, ["tarikh", "tareekh", "taarikh", "tarik", "date", "तारीख", "तारीक"]]]);

const MAX_LMP_AGE_DAYS = 300;
const DAY_MS = 86_400_000;

export function todayIn(now: Date, timeZone = "Asia/Kolkata"): Ymd {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(now)
    .split("-")
    .map(Number);
  return { y: y ?? 1970, m: m ?? 1, d: d ?? 1 };
}

const utc = (date: Ymd): number => Date.UTC(date.y, date.m - 1, date.d);

function fromUtc(ms: number): Ymd {
  const x = new Date(ms);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
}

const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

function addMonths(date: Ymd, n: number): Ymd {
  const total = date.y * 12 + (date.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { y, m, d: Math.min(date.d, daysInMonth(y, m)) };
}

const addDays = (date: Ymd, n: number): Ymd => fromUtc(utc(date) + n * DAY_MS);

function latestPast(today: Ymd, m: number, d: number): Ymd | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  for (const y of [today.y, today.y - 1]) {
    if (d <= daysInMonth(y, m) && utc({ y, m, d }) <= utc(today)) return { y, m, d };
  }
  return null;
}

export const formatYmd = (date: Ymd): string =>
  `${String(date.y).padStart(4, "0")}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;

export type DateParse = { readonly ok: true; readonly date: string; readonly confidence: number } | { readonly ok: false; readonly reason: string };

function within(today: Ymd, date: Ymd | null, confidence: number): DateParse {
  if (!date) return { ok: false, reason: "date is not a real calendar date" };
  const age = (utc(today) - utc(date)) / DAY_MS;
  if (age < 0) return { ok: false, reason: "date is in the future" };
  if (age > MAX_LMP_AGE_DAYS) return { ok: false, reason: "date is too long ago for a last period" };
  return { ok: true, date: formatYmd(date), confidence };
}

const dayLike = (n: NumberMention | undefined): n is NumberMention => !!n && Number.isInteger(n.value) && n.value >= 1 && n.value <= 31;

export function parseLmp(u: Utterance, today: Ymd): DateParse | null {
  const numeric = u.norm.match(/(?<!\d)(\d{1,2})\s*[/\-.]\s*(\d{1,2})(?:\s*[/\-.]\s*(\d{4}|\d{2}))?(?!\d)/);
  if (numeric) {
    const d = Number(numeric[1]);
    const m = Number(numeric[2]);
    if (numeric[3]) {
      const y = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
      const valid = m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
      return within(today, valid ? { y, m, d } : null, 0.85);
    }
    return within(today, latestPast(today, m, d), 0.8);
  }

  const keys = u.keys;
  const numbers = findNumbers(keys);
  const month = MONTHS.find(keys).find((mm) => numbers.some((n) => n.end === mm.start || n.start === mm.end || n.start === mm.end + 1));
  if (month) {
    const day = numbers.find((n) => n.end === month.start) ?? numbers.find((n) => n.start >= month.end && n.start <= month.end + 2 && dayLike(n));
    const year = numbers.find((n) => n.start >= month.end && n.value >= 2000 && n.value <= 2100);
    if (dayLike(day)) {
      if (year) {
        const valid = day.value <= daysInMonth(year.value, month.tag);
        return within(today, valid ? { y: year.value, m: month.tag, d: day.value } : null, 0.85);
      }
      return within(today, latestPast(today, month.tag, day.value), 0.8);
    }
  }

  const tarikh = TARIKH.find(keys)[0];
  const monthRef = MONTH_REFS.find(keys)[0];
  const dayOfMonth = tarikh
    ? numbers.find((n) => n.end === tarikh.start && dayLike(n)) ?? numbers.find((n) => n.start === tarikh.end && dayLike(n))
    : undefined;
  if (monthRef && (dayOfMonth || (!tarikh && numbers.length === 1 && dayLike(numbers[0])))) {
    const day = (dayOfMonth ?? numbers[0]) as NumberMention;
    const base = addMonths({ y: today.y, m: today.m, d: 1 }, monthRef.tag);
    const valid = day.value <= daysInMonth(base.y, base.m);
    return within(today, valid ? { ...base, d: day.value } : null, 0.8);
  }

  const unit = UNITS.find(keys)[0];
  if (unit) {
    const qty = numbers.find((n) => n.end === unit.start)?.value ?? (LAST.find(keys).some((l) => l.end === unit.start) ? 1 : undefined);
    if (qty !== undefined && qty > 0) {
      if (unit.tag === "day") return within(today, addDays(today, -Math.round(qty)), 0.75);
      if (unit.tag === "week") return within(today, addDays(today, -Math.round(qty * 7)), 0.7);
      if (Number.isInteger(qty)) return within(today, addMonths(today, -qty), 0.7);
      return within(today, addDays(today, -Math.round(qty * 30)), 0.65);
    }
  }

  if (dayOfMonth) {
    const base = dayOfMonth.value <= today.d ? today : addMonths({ y: today.y, m: today.m, d: 1 }, -1);
    const valid = dayOfMonth.value <= daysInMonth(base.y, base.m);
    return within(today, valid ? { y: base.y, m: base.m, d: dayOfMonth.value } : null, 0.6);
  }
  return null;
}
