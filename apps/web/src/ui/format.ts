import { FIELDS, fieldDef, type CapturedField, type FieldId, type FieldValue, type FormState, type Utterance } from "@apniboli/core";

export interface Bilingual {
  readonly hi: string;
  readonly en: string;
}

export const FIELD_LABELS: Record<FieldId, Bilingual> = {
  full_name: { hi: "पूरा नाम", en: "Full name" },
  age: { hi: "उम्र", en: "Age" },
  phone: { hi: "मोबाइल नंबर", en: "Mobile number" },
  village: { hi: "गाँव", en: "Village" },
  is_pregnant: { hi: "अभी गर्भवती", en: "Currently pregnant" },
  lmp_date: { hi: "आखिरी माहवारी", en: "Last menstrual period" },
  prior_pregnancies: { hi: "पहले के गर्भ", en: "Previous pregnancies" },
  prior_live_births: { hi: "जीवित जन्म", en: "Live births" },
  hb_level: { hi: "हीमोग्लोबिन", en: "Haemoglobin (g/dL)" },
  danger_signs: { hi: "खतरे के लक्षण", en: "Danger signs" },
  previous_complications: { hi: "पिछली दिक्कतें", en: "Previous complications" },
  jsy_bank_account: { hi: "JSY बैंक खाता", en: "JSY bank account" },
  using_contraception: { hi: "परिवार नियोजन", en: "Using contraception" },
  contraception_method: { hi: "नियोजन का तरीका", en: "Contraception method" },
  wants_pregnancy_next_year: { hi: "अगले साल बच्चा चाहती हैं", en: "Wants a child next year" },
};

const YES: Bilingual = { hi: "हाँ", en: "Yes" };
const NO: Bilingual = { hi: "नहीं", en: "No" };

function optionLabel(field: FieldId, id: string): Bilingual {
  return fieldDef(field).options?.find((o) => o.id === id)?.label ?? { hi: id, en: id };
}

function formatDate(iso: string): Bilingual {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return { hi: iso, en: iso };
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
  return { hi: date.toLocaleDateString("hi-IN", options), en: date.toLocaleDateString("en-IN", options) };
}

function formatPhone(digits: string): string {
  return digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

export function formatValue(field: FieldId, value: FieldValue): Bilingual {
  switch (value.kind) {
    case "text":
      return { hi: value.value, en: value.value };
    case "number":
      return { hi: String(value.value), en: String(value.value) };
    case "phone":
      return { hi: formatPhone(value.value), en: formatPhone(value.value) };
    case "date":
      return formatDate(value.value);
    case "yes_no":
      return value.value ? YES : NO;
    case "choice":
      return optionLabel(field, value.value);
    case "multi_choice": {
      const labels = value.value.map((id) => optionLabel(field, id));
      return { hi: labels.map((l) => l.hi).join(", "), en: labels.map((l) => l.en).join(", ") };
    }
  }
}

export type ConfidenceLevel = "confirmed" | "high" | "medium" | "low";

export function confidenceLevel(captured: CapturedField): ConfidenceLevel {
  if (captured.confirmed) return "confirmed";
  if (captured.confidence >= 0.8) return "high";
  if (captured.confidence >= 0.5) return "medium";
  return "low";
}

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, Bilingual> = {
  confirmed: { hi: "पक्का", en: "Confirmed" },
  high: { hi: "भरोसा ज़्यादा", en: "High confidence" },
  medium: { hi: "भरोसा मध्यम", en: "Medium confidence" },
  low: { hi: "भरोसा कम", en: "Low confidence" },
};

export function correctionHint(field: FieldId): Bilingual {
  const label = FIELD_LABELS[field];
  return {
    hi: `बदलने के लिए बस बोलिए: "${label.hi} गलत है, सही है ..."`,
    en: `To correct it, just say: "${label.en} is wrong, it is ..."`,
  };
}

export function formatPrompt(line: Utterance | null, state: FormState | null): string {
  const pending = state?.pendingConfirm;
  if (pending) {
    const { field, candidate } = pending;
    return `Is this correct? ${FIELD_LABELS[field].en}: ${formatValue(field, candidate.value).en}`;
  }

  const question = line && FIELDS.find(({ question }) => line.text.endsWith(question.hi))?.question.en;
  const activeQuestion = state?.activeField ? fieldDef(state.activeField).question.en : null;
  switch (line?.purpose) {
    case "question":
      return question ?? activeQuestion ?? "Please answer the next question.";
    case "reprompt":
      return `Please try again. ${question ?? activeQuestion ?? ""}`.trimEnd();
    case "summary":
      return "Review the answers captured so far.";
    case "affirmation":
      return "Answer recorded.";
    case "status":
      return line.text === "फ़ॉर्म पूरा हो गया है।" ? "Registration complete." : "Starting registration…";
    default:
      return activeQuestion ?? "Getting the next question ready…";
  }
}
