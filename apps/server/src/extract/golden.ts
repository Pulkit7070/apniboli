import type { ExtractRequest, ExtractionResult, FieldId, FieldValue } from "@apniboli/core";

export const GOLDEN_NOW = new Date("2026-11-26T06:30:00Z");

export type Dialect = "hindi" | "bhojpuri" | "awadhi" | "maithili" | "hinglish";

export type Expected =
  | { readonly intent: "answer" | "correction"; readonly field: FieldId; readonly value: FieldValue; readonly toleranceDays?: number }
  | { readonly intent: "confirm"; readonly accepted: boolean }
  | { readonly intent: "repeat_request" }
  | { readonly intent: "unclear" };

export interface GoldenCase {
  readonly id: string;
  readonly dialect: Dialect;
  readonly request: ExtractRequest;
  readonly expected: Expected;
}

const req = (
  activeField: FieldId,
  transcript: string,
  awaiting: ExtractRequest["awaiting"] = "answer",
  answered: ExtractRequest["answered"] = {},
): ExtractRequest => ({ sessionId: "golden", activeField, awaiting, transcript, answered, recentTurns: [] });

const answer = (field: FieldId, value: FieldValue, toleranceDays?: number): Expected =>
  toleranceDays === undefined ? { intent: "answer", field, value } : { intent: "answer", field, value, toleranceDays };
const text = (value: string): FieldValue => ({ kind: "text", value });
const num = (value: number): FieldValue => ({ kind: "number", value });
const yes = (value: boolean): FieldValue => ({ kind: "yes_no", value });
const date = (value: string): FieldValue => ({ kind: "date", value });
const multi = (...value: string[]): FieldValue => ({ kind: "multi_choice", value });
const choice = (value: string): FieldValue => ({ kind: "choice", value });

export const GOLDEN: readonly GoldenCase[] = [
  { id: "name-hindi", dialect: "hindi", request: req("full_name", "मेरा नाम सुनीता देवी है"), expected: answer("full_name", text("सुनीता देवी")) },
  { id: "name-bhojpuri", dialect: "bhojpuri", request: req("full_name", "hamar naam rinku kumari ba"), expected: answer("full_name", text("Rinku Kumari")) },
  { id: "name-chatty", dialect: "awadhi", request: req("full_name", "हमका सब गुड़िया कहत हैं, असली नाम गीता यादव है"), expected: answer("full_name", text("गीता यादव")) },
  { id: "age-digits", dialect: "hindi", request: req("age", "मेरी उम्र 24 साल है"), expected: answer("age", num(24)) },
  { id: "age-bhojpuri-words", dialect: "bhojpuri", request: req("age", "chhabbis baris ke bani"), expected: answer("age", num(26)) },
  { id: "age-maithili", dialect: "maithili", request: req("age", "hamar umar baais saal achhi"), expected: answer("age", num(22)) },
  { id: "age-self-correct", dialect: "hinglish", request: req("age", "pachchis... nahi nahi sattais"), expected: answer("age", num(27)) },
  { id: "age-unsure", dialect: "hindi", request: req("age", "उम्र तो याद नहीं, शायद"), expected: { intent: "unclear" } },
  { id: "age-distracted", dialect: "hindi", request: req("age", "abhi bachcha ro raha hai, ek minute"), expected: { intent: "unclear" } },
  { id: "phone-words", dialect: "hindi", request: req("phone", "नौ आठ सात छह पाँच चार तीन दो एक शून्य"), expected: answer("phone", { kind: "phone", value: "9876543210" }) },
  { id: "phone-digits", dialect: "hinglish", request: req("phone", "mera number 98390 44127 hai"), expected: answer("phone", { kind: "phone", value: "9839044127" }) },
  { id: "phone-double", dialect: "bhojpuri", request: req("phone", "nau chaar double five, saat do, teen aath ek ek"), expected: answer("phone", { kind: "phone", value: "9455723811" }) },
  { id: "phone-short", dialect: "hinglish", request: req("phone", "98390 4412"), expected: { intent: "unclear" } },
  { id: "village-awadhi", dialect: "awadhi", request: req("village", "हम रामपुर गाँव मा रहित है"), expected: answer("village", text("रामपुर")) },
  { id: "village-hinglish", dialect: "hinglish", request: req("village", "village ka naam Belwa hai, district Gonda"), expected: answer("village", text("Belwa")) },
  { id: "pregnant-bhojpuri-yes", dialect: "bhojpuri", request: req("is_pregnant", "ho, pet se bani"), expected: answer("is_pregnant", yes(true)) },
  { id: "pregnant-awadhi-no", dialect: "awadhi", request: req("is_pregnant", "naahin, abhin nahin"), expected: answer("is_pregnant", yes(false)) },
  { id: "pregnant-self-correct", dialect: "hindi", request: req("is_pregnant", "haan... nahi nahi, abhi nahi hai"), expected: answer("is_pregnant", yes(false)) },
  { id: "pregnant-awadhi-yes", dialect: "awadhi", request: req("is_pregnant", "hau, umeed se hain"), expected: answer("is_pregnant", yes(true)) },
  { id: "pregnant-maithili-yes", dialect: "maithili", request: req("is_pregnant", "hañ, hum pet sa chhi, teesra mahina chal raha"), expected: answer("is_pregnant", yes(true)) },
  { id: "lmp-relative-months", dialect: "hindi", request: req("lmp_date", "do mahine pehle aayi thi"), expected: answer("lmp_date", date("2026-09-26"), 2) },
  { id: "lmp-absolute-devanagari", dialect: "hindi", request: req("lmp_date", "12 सितंबर को"), expected: answer("lmp_date", date("2026-09-12")) },
  { id: "lmp-last-month-day", dialect: "hinglish", request: req("lmp_date", "pichhle mahine ki paanch tarikh"), expected: answer("lmp_date", date("2026-10-05")) },
  { id: "lmp-bhojpuri-dedh", dialect: "bhojpuri", request: req("lmp_date", "dedh mahina ho gail"), expected: answer("lmp_date", date("2026-10-12"), 3) },
  { id: "lmp-numeric", dialect: "hinglish", request: req("lmp_date", "5/10/2026"), expected: answer("lmp_date", date("2026-10-05")) },
  { id: "lmp-weeks", dialect: "bhojpuri", request: req("lmp_date", "teen hafta pahile"), expected: answer("lmp_date", date("2026-11-05"), 1) },
  { id: "pregnancies-count", dialect: "hindi", request: req("prior_pregnancies", "do baar"), expected: answer("prior_pregnancies", num(2)) },
  { id: "pregnancies-first", dialect: "hindi", request: req("prior_pregnancies", "pehli baar hai, ye pehla bachcha hai"), expected: answer("prior_pregnancies", num(0)) },
  { id: "births-count", dialect: "hinglish", request: req("prior_live_births", "teen bachche hain, sab zinda"), expected: answer("prior_live_births", num(3)) },
  { id: "births-mixed", dialect: "bhojpuri", request: req("prior_live_births", "chaar baar pet se rahni, du go bachcha jinda ba"), expected: answer("prior_live_births", num(2)) },
  { id: "hb-saadhe", dialect: "hindi", request: req("hb_level", "saadhe nau aaya tha"), expected: answer("hb_level", num(9.5)) },
  { id: "hb-point", dialect: "hinglish", request: req("hb_level", "HB das point do hai"), expected: answer("hb_level", num(10.2)) },
  { id: "hb-digits-devanagari", dialect: "hindi", request: req("hb_level", "हीमोग्लोबिन 11.4 आया"), expected: answer("hb_level", num(11.4)) },
  { id: "hb-paune", dialect: "awadhi", request: req("hb_level", "paune gyarah"), expected: answer("hb_level", num(10.75)) },
  { id: "danger-none", dialect: "hindi", request: req("danger_signs", "nahi, koi dikkat nahi hai"), expected: answer("danger_signs", multi("none")) },
  { id: "danger-multi", dialect: "hinglish", request: req("danger_signs", "haan, pair me sujan hai aur sir me bahut dard rehta hai"), expected: answer("danger_signs", multi("severe_headache", "swelling")) },
  { id: "danger-negation", dialect: "hindi", request: req("danger_signs", "bukhar nahi hai, lekin bachcha kam hil raha hai"), expected: answer("danger_signs", multi("reduced_movement")) },
  { id: "danger-bhojpuri", dialect: "bhojpuri", request: req("danger_signs", "kapaar bahut piraat ba aur aankh ke aage andhera"), expected: answer("danger_signs", multi("severe_headache")) },
  { id: "complication-csection", dialect: "hindi", request: req("previous_complications", "pichhli baar operation se bachcha hua tha"), expected: answer("previous_complications", multi("c_section")) },
  {
    id: "complication-multi",
    dialect: "hinglish",
    request: req("previous_complications", "ek baar bachcha gir gaya tha, aur pichhli delivery me bahut khoon gaya"),
    expected: answer("previous_complications", multi("miscarriage", "heavy_bleeding")),
  },
  { id: "jsy-yes", dialect: "hindi", request: req("jsy_bank_account", "haan ji, bank me khata hai"), expected: answer("jsy_bank_account", yes(true)) },
  { id: "jsy-maithili-no", dialect: "maithili", request: req("jsy_bank_account", "nai, khata nai achhi"), expected: answer("jsy_bank_account", yes(false)) },
  { id: "contraception-no", dialect: "hindi", request: req("using_contraception", "nahi, kuch nahi apnati"), expected: answer("using_contraception", yes(false)) },
  { id: "method-copper-t", dialect: "hinglish", request: req("contraception_method", "copper T lagwaya hai"), expected: answer("contraception_method", choice("iud")) },
  { id: "method-antara", dialect: "awadhi", request: req("contraception_method", "antara ka sui lagwati hun"), expected: answer("contraception_method", choice("injection")) },
  { id: "method-mala-d", dialect: "bhojpuri", request: req("contraception_method", "mala d khaat bani"), expected: answer("contraception_method", choice("pill")) },
  { id: "wants-no", dialect: "hindi", request: req("wants_pregnancy_next_year", "abhi nahi chahiye, do saal baad"), expected: answer("wants_pregnancy_next_year", yes(false)) },
  { id: "confirm-yes", dialect: "hindi", request: req("age", "haan sahi hai", "confirm"), expected: { intent: "confirm", accepted: true } },
  { id: "confirm-no", dialect: "hindi", request: req("age", "nahi galat hai", "confirm"), expected: { intent: "confirm", accepted: false } },
  { id: "confirm-bhojpuri", dialect: "bhojpuri", request: req("phone", "ha, thik ba", "confirm"), expected: { intent: "confirm", accepted: true } },
  { id: "confirm-with-value", dialect: "hindi", request: req("age", "nahi, sattais hai", "confirm"), expected: { intent: "correction", field: "age", value: num(27) } },
  {
    id: "cross-field-correction",
    dialect: "hinglish",
    request: req("hb_level", "umar galat hai, chhabbis hai", "answer", { age: num(24) }),
    expected: { intent: "correction", field: "age", value: num(26) },
  },
  { id: "repeat-hindi", dialect: "hindi", request: req("lmp_date", "phir se boliye"), expected: { intent: "repeat_request" } },
  { id: "repeat-bhojpuri", dialect: "bhojpuri", request: req("hb_level", "ka kahlu? samajh na aail"), expected: { intent: "repeat_request" } },
  { id: "repeat-maithili", dialect: "maithili", request: req("danger_signs", "ki kahlahu?"), expected: { intent: "repeat_request" } },
];

const DAY_MS = 86_400_000;
const norm = (s: string): string => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

function sameValue(a: FieldValue, b: FieldValue, toleranceDays: number): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "multi_choice" && b.kind === "multi_choice") return [...a.value].sort().join() === [...b.value].sort().join();
  if (a.kind === "date" && b.kind === "date") return Math.abs(Date.parse(a.value) - Date.parse(b.value)) <= toleranceDays * DAY_MS;
  if (a.kind === "text" && b.kind === "text") return norm(a.value) === norm(b.value);
  return a.value === b.value;
}

export function matches(expected: Expected, actual: ExtractionResult): boolean {
  if (expected.intent !== actual.intent) return false;
  if (expected.intent === "confirm" && actual.intent === "confirm") return expected.accepted === actual.accepted;
  if ((expected.intent === "answer" || expected.intent === "correction") && (actual.intent === "answer" || actual.intent === "correction")) {
    return expected.field === actual.field && sameValue(expected.value, actual.value, expected.toleranceDays ?? 0);
  }
  return true;
}
