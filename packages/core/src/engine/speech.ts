import type { FieldId, FieldValue, Utterance } from "../contracts";
import { fieldDef } from "../schema";

const LABEL: Record<FieldId, string> = {
  full_name: "नाम",
  age: "उम्र",
  phone: "मोबाइल नंबर",
  village: "गाँव",
  is_pregnant: "गर्भवती",
  lmp_date: "आखिरी माहवारी",
  prior_pregnancies: "पहले गर्भ",
  prior_live_births: "जीवित बच्चे",
  hb_level: "हीमोग्लोबिन",
  danger_signs: "तकलीफ़",
  previous_complications: "पिछली दिक्कत",
  jsy_bank_account: "बैंक खाता",
  using_contraception: "परिवार नियोजन",
  contraception_method: "तरीका",
  wants_pregnancy_next_year: "अगले साल बच्चा",
};

const SIMPLE: Record<FieldId, string> = {
  full_name: "अपना नाम बताइए।",
  age: "आप कितने साल की हैं?",
  phone: "फ़ोन नंबर एक एक अंक करके बोलिए।",
  village: "गाँव का नाम बताइए।",
  is_pregnant: "क्या पेट में बच्चा है? हाँ या नहीं बोलिए।",
  lmp_date: "पिछली बार महीना किस तारीख़ को आया था?",
  prior_pregnancies: "पहले कितनी बार पेट से रहीं?",
  prior_live_births: "कितने बच्चे ज़िंदा पैदा हुए?",
  hb_level: "हीमोग्लोबिन की गिनती बताइए, जैसे दस या ग्यारह।",
  danger_signs: "खून आना, सिरदर्द, सूजन, बुखार या पेट दर्द में से कुछ है? नहीं तो कोई नहीं बोलिए।",
  previous_complications: "पिछली बार ऑपरेशन, गर्भ गिरना या ज़्यादा खून बहा था? नहीं तो कोई नहीं बोलिए।",
  jsy_bank_account: "क्या बैंक में खाता है? हाँ या नहीं बोलिए।",
  using_contraception: "क्या बच्चा रोकने का कोई तरीका अपना रही हैं? हाँ या नहीं बोलिए।",
  contraception_method: "कौन सा तरीका: कंडोम, गोली, कॉपर-टी, सुई या नसबंदी?",
  wants_pregnancy_next_year: "क्या अगले साल बच्चा चाहती हैं? हाँ या नहीं बोलिए।",
};

const UNIT: Partial<Record<FieldId, string>> = { age: "साल", prior_pregnancies: "बार" };

const DIGITS = ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ"];

const MONTHS = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

const utter = (text: string, purpose: Utterance["purpose"]): Utterance => ({ text, lang: "hi-IN", purpose });

function optionLabel(field: FieldId, id: string): string {
  return fieldDef(field).options?.find((o) => o.id === id)?.label.hi ?? id;
}

export function spoken(field: FieldId, value: FieldValue): string {
  switch (value.kind) {
    case "text":
      return value.value;
    case "number": {
      const unit = UNIT[field];
      return unit ? `${value.value} ${unit}` : String(value.value);
    }
    case "phone":
      return [...value.value].map((d) => DIGITS[Number(d)]).join(" ");
    case "date": {
      const [y, m, d] = value.value.split("-");
      return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
    }
    case "yes_no":
      return value.value ? "हाँ" : "नहीं";
    case "choice":
      return optionLabel(field, value.value);
    case "multi_choice":
      return value.value.map((id) => optionLabel(field, id)).join(", ");
  }
}

const named = (field: FieldId, value: FieldValue): string => `${LABEL[field]} ${spoken(field, value)}`;

export const say = {
  greeting: () => utter("नमस्ते! चलिए पंजीकरण शुरू करते हैं।", "status"),
  question: (field: FieldId) => utter(fieldDef(field).question.hi, "question"),
  confirm: (field: FieldId, value: FieldValue) => utter(`${named(field, value)}, सही है?`, "confirm"),
  accepted: (field: FieldId, value: FieldValue) => utter(`ठीक है, ${named(field, value)}।`, "affirmation"),
  changed: (field: FieldId, value: FieldValue, dropped: readonly FieldId[]) =>
    utter(
      dropped.length
        ? `ठीक है, ${LABEL[field]} अब ${spoken(field, value)}, इसलिए ${dropped.map((f) => LABEL[f]).join(", ")} के जवाब हटा दिए।`
        : `ठीक है, ${LABEL[field]} अब ${spoken(field, value)}।`,
      "affirmation",
    ),
  invalid: (reason: string, field: FieldId) => utter(`${reason} ${fieldDef(field).question.hi}`, "reprompt"),
  rejected: (field: FieldId) => utter(`ठीक है, फिर से बताइए। ${fieldDef(field).question.hi}`, "reprompt"),
  simpler: (field: FieldId) => utter(`माफ़ कीजिए, समझ नहीं आया। ${SIMPLE[field]}`, "reprompt"),
  confirmAgain: (field: FieldId, value: FieldValue) => utter(`हाँ या नहीं बोलिए। ${named(field, value)}, सही है?`, "reprompt"),
  confirmFirst: (field: FieldId, value: FieldValue) => utter(`पहले यह बताइए: ${named(field, value)}, सही है?`, "reprompt"),
  notApplicable: (next: string) => utter(`यह सवाल अभी लागू नहीं है। ${next}`, "reprompt"),
  done: () => utter("फ़ॉर्म पूरा हो गया है।", "status"),
  summary: (entries: readonly (readonly [FieldId, FieldValue])[]) =>
    utter(
      entries.length
        ? `आपकी जानकारी: ${entries.map(([f, v]) => named(f, v)).join(", ")}।`
        : "अभी तक कोई जानकारी नहीं मिली।",
      "summary",
    ),
};
