import type { ChoiceOption, FieldDef, FieldId } from "./contracts";

const none: ChoiceOption = { id: "none", label: { hi: "कोई नहीं", en: "None" } };

export const DANGER_SIGNS: readonly ChoiceOption[] = [
  { id: "bleeding", label: { hi: "खून आना", en: "Vaginal bleeding" } },
  { id: "severe_headache", label: { hi: "तेज़ सिरदर्द या धुंधला दिखना", en: "Severe headache or blurred vision" } },
  { id: "swelling", label: { hi: "हाथ, पैर या चेहरे पर सूजन", en: "Swelling of hands, feet or face" } },
  { id: "fever", label: { hi: "तेज़ बुखार", en: "High fever" } },
  { id: "reduced_movement", label: { hi: "बच्चे का कम हिलना", en: "Reduced fetal movement" } },
  { id: "abdominal_pain", label: { hi: "पेट में तेज़ दर्द", en: "Severe abdominal pain" } },
  none,
];

export const PREVIOUS_COMPLICATIONS: readonly ChoiceOption[] = [
  { id: "c_section", label: { hi: "पहले ऑपरेशन से डिलीवरी", en: "Previous C-section" } },
  { id: "stillbirth", label: { hi: "पहले मरा हुआ बच्चा पैदा हुआ", en: "Previous stillbirth" } },
  { id: "miscarriage", label: { hi: "पहले गर्भ गिरा", en: "Previous miscarriage" } },
  { id: "heavy_bleeding", label: { hi: "पिछली डिलीवरी में ज़्यादा खून बहा", en: "Heavy bleeding in last delivery" } },
  none,
];

export const CONTRACEPTION_METHODS: readonly ChoiceOption[] = [
  { id: "condom", label: { hi: "कंडोम", en: "Condom" } },
  { id: "pill", label: { hi: "गोली", en: "Oral pill" } },
  { id: "iud", label: { hi: "कॉपर-टी", en: "IUD / Copper-T" } },
  { id: "injection", label: { hi: "इंजेक्शन (अंतरा)", en: "Injectable (Antara)" } },
  { id: "sterilization", label: { hi: "नसबंदी", en: "Sterilization" } },
];

export const FIELDS: readonly FieldDef[] = [
  { id: "full_name", kind: "text", alwaysConfirm: true, question: { hi: "आपका पूरा नाम क्या है?", en: "What is your full name?" } },
  { id: "age", kind: "number", min: 13, max: 55, alwaysConfirm: false, question: { hi: "आपकी उम्र कितनी है?", en: "How old are you?" } },
  { id: "phone", kind: "phone", alwaysConfirm: true, question: { hi: "आपका मोबाइल नंबर बताइए।", en: "What is your mobile number?" } },
  { id: "village", kind: "text", alwaysConfirm: false, question: { hi: "आप किस गाँव से हैं?", en: "Which village are you from?" } },
  { id: "is_pregnant", kind: "yes_no", alwaysConfirm: false, question: { hi: "क्या आप अभी गर्भवती हैं?", en: "Are you currently pregnant?" } },
  { id: "lmp_date", kind: "date", alwaysConfirm: true, showIf: { field: "is_pregnant", equals: true }, question: { hi: "आखिरी माहवारी किस तारीख को आई थी?", en: "When was your last menstrual period?" } },
  { id: "prior_pregnancies", kind: "number", min: 0, max: 15, alwaysConfirm: false, showIf: { field: "is_pregnant", equals: true }, question: { hi: "इससे पहले आप कितनी बार गर्भवती हुई हैं?", en: "How many times have you been pregnant before?" } },
  { id: "prior_live_births", kind: "number", min: 0, max: 15, alwaysConfirm: false, showIf: { field: "is_pregnant", equals: true }, question: { hi: "कितने बच्चे जीवित पैदा हुए?", en: "How many children were born alive?" } },
  { id: "hb_level", kind: "number", min: 3, max: 18, alwaysConfirm: true, showIf: { field: "is_pregnant", equals: true }, question: { hi: "खून की जाँच में हीमोग्लोबिन कितना आया?", en: "What was the haemoglobin level in the blood test?" } },
  { id: "danger_signs", kind: "multi_choice", options: DANGER_SIGNS, alwaysConfirm: false, showIf: { field: "is_pregnant", equals: true }, question: { hi: "क्या इनमें से कोई तकलीफ़ है: खून आना, तेज़ सिरदर्द, सूजन, बुखार, बच्चे का कम हिलना, या पेट में तेज़ दर्द?", en: "Any of these: bleeding, severe headache, swelling, fever, reduced fetal movement, or severe abdominal pain?" } },
  { id: "previous_complications", kind: "multi_choice", options: PREVIOUS_COMPLICATIONS, alwaysConfirm: false, showIf: { field: "is_pregnant", equals: true }, question: { hi: "पिछली गर्भावस्था में कोई दिक्कत हुई थी, जैसे ऑपरेशन, गर्भ गिरना, या ज़्यादा खून बहना?", en: "Any problems in a previous pregnancy, like a C-section, miscarriage, or heavy bleeding?" } },
  { id: "jsy_bank_account", kind: "yes_no", alwaysConfirm: false, showIf: { field: "is_pregnant", equals: true }, question: { hi: "क्या आपका बैंक खाता है जिसमें जननी सुरक्षा का पैसा आ सके?", en: "Do you have a bank account for the JSY payment?" } },
  { id: "using_contraception", kind: "yes_no", alwaysConfirm: false, showIf: { field: "is_pregnant", equals: false }, question: { hi: "क्या आप अभी कोई परिवार नियोजन का तरीका अपना रही हैं?", en: "Are you currently using any family planning method?" } },
  { id: "contraception_method", kind: "choice", options: CONTRACEPTION_METHODS, alwaysConfirm: false, showIf: { field: "using_contraception", equals: true }, question: { hi: "कौन सा तरीका: कंडोम, गोली, कॉपर-टी, इंजेक्शन, या नसबंदी?", en: "Which method: condom, pill, Copper-T, injection, or sterilization?" } },
  { id: "wants_pregnancy_next_year", kind: "yes_no", alwaysConfirm: false, showIf: { field: "is_pregnant", equals: false }, question: { hi: "क्या आप अगले एक साल में बच्चा चाहती हैं?", en: "Do you want to have a child in the next year?" } },
];

const byId = new Map<FieldId, FieldDef>(FIELDS.map((f) => [f.id, f]));

export function fieldDef(id: FieldId): FieldDef {
  const def = byId.get(id);
  if (!def) throw new Error(`unknown field ${id}`);
  return def;
}
