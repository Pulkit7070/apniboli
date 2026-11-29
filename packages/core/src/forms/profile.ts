import { parseAnswer, type AnswerValue, type FormQuestion } from "./index";

export const PROFILE_FIELDS = [
  { key: "name", label: "Full name", match: /\b(full\s*)?name\b|naam|नाम/i },
  { key: "phone", label: "Mobile number", match: /mobile|phone|contact\s*no|whats\s*app|फ़?फोन|मोबाइल/i },
  { key: "village", label: "Village", match: /village|gaon|gram\b|गाँव|गांव|ग्राम|विलेज|गांड/i },
  { key: "district", label: "District", match: /district|zila|jila|ज़िला|जिला/i },
  { key: "state", label: "State", match: /\bstate\b|rajya|राज्य/i },
  { key: "age", label: "Age", match: /\bage\b|umar|umr|उम्र|आयु/i },
  { key: "gender", label: "Gender", match: /gender|sex\b|ling|लिंग/i },
  { key: "occupation", label: "Occupation", match: /occupation|profession|work\b|kaam|पेशा|व्यवसाय|काम/i },
  { key: "income", label: "Annual income", match: /income|aay\b|aamdani|आय|आमदनी/i },
  { key: "bank_account", label: "Has bank account", match: /bank\s*account|बैंक\s*खाता/i },
  { key: "aadhaar", label: "Aadhaar", match: /aadhaar|aadhar|आधार/i },
  { key: "email", label: "Email", match: /e-?mail|ईमेल/i },
] as const;

export type ProfileKey = (typeof PROFILE_FIELDS)[number]["key"];
export type ProfileValue = { readonly value: AnswerValue; readonly display: string };
export type ProfileValues = Partial<Record<ProfileKey, ProfileValue>>;

export function profileKeyFor(question: Pick<FormQuestion, "en" | "hi" | "kind">): ProfileKey | null {
  if (question.kind === "phone") return "phone";
  const text = `${question.en} ${question.hi}`;
  const order: ProfileKey[] = ["bank_account", "aadhaar", "email", "phone", "district", "village", "state", "age", "gender", "income", "occupation", "name"];
  const relative = /father|husband|mother|guardian|nominee|pita|pati|mata|पिता|पति|माता/i.test(text);
  for (const key of order) {
    const field = PROFILE_FIELDS.find((f) => f.key === key);
    if (field?.match.test(text)) return relative && (key === "name" || key === "phone" || key === "age") ? null : key;
  }
  return null;
}

function fits(question: FormQuestion, value: ProfileValue): boolean {
  switch (question.kind) {
    case "number": return typeof value.value === "number" && (question.min === undefined || value.value >= question.min) && (question.max === undefined || value.value <= question.max);
    case "yes_no": return typeof value.value === "boolean";
    case "phone": return typeof value.value === "string" && /^\d{10}$/.test(value.value);
    case "choice": return typeof value.value === "string" && (question.options ?? []).includes(value.value);
    default: return typeof value.value === "string" || typeof value.value === "number";
  }
}

export function prefillFromProfile(questions: readonly FormQuestion[], profile: ProfileValues): Record<string, ProfileValue> {
  const out: Record<string, ProfileValue> = {};
  for (const q of questions) {
    const key = profileKeyFor(q);
    const value = key ? profile[key] : undefined;
    if (!value) continue;
    if (q.kind === "choice" && typeof value.value === "string") {
      const picked = parseAnswer(q, value.value);
      if (picked.ok) out[q.id] = { value: picked.value, display: picked.display };
      continue;
    }
    if (fits(q, value)) out[q.id] = value;
  }
  return out;
}

export function profileFromAnswers(questions: readonly FormQuestion[], answers: Readonly<Record<string, ProfileValue>>): ProfileValues {
  const out: ProfileValues = {};
  for (const q of questions) {
    const key = profileKeyFor(q);
    const answer = answers[q.id];
    if (key && answer) out[key] = { value: answer.value, display: answer.display };
  }
  return out;
}
