import type { FieldId } from "../contracts";
import { normalize, phraseTable, skeleton, type PhraseTable } from "./text";

export type Stance = "yes" | "no" | "weak_yes";

const YES = [
  "haan", "han", "ha", "haa", "haanji", "hanji", "haan ji", "ji haan", "ji ha", "haan haan", "ha ha",
  "hau", "hav", "haw", "hao", "bilkul", "yes", "yeah", "yep",
  "हाँ", "हां", "हा", "हाँ जी", "जी हाँ", "हाँ हाँ", "हौ", "हव", "बिल्कुल", "बिलकुल",
];
const NO = [
  "nahi", "nahin", "nahee", "nai", "na", "naa", "naahi", "naahin", "nahiin", "no", "nope", "not",
  "ji nahi", "nahi ji", "na ji", "nahi nahi",
  "नहीं", "नही", "ना", "नाहीं", "नहीं जी", "जी नहीं",
];
const CONFIRM_YES = [
  "sahi", "sahi hai", "sahee", "theek", "thik", "theek hai", "thik ba", "theek ba", "sahi ba", "ekdam sahi",
  "galat nahi", "galat nahin", "correct", "right", "ok", "okay", "accha", "achha", "acha", "haan likh lo",
  "सही", "सही है", "ठीक", "ठीक है", "गलत नहीं", "अच्छा",
];
const CONFIRM_NO = [
  "galat", "galt", "galti", "wrong", "sahi nahi", "sahi nahin", "theek nahi", "thik nahi", "thik na", "sahi na",
  "गलत", "सही नहीं", "ठीक नहीं",
];

export const ANSWER_STANCE = phraseTable<Stance>([
  ["yes", YES],
  ["no", NO],
  ["weak_yes", ["ji", "जी", "ho", "हो"]],
]);

export const CONFIRM_STANCE = phraseTable<Stance>([
  ["yes", [...YES, ...CONFIRM_YES]],
  ["no", [...NO, ...CONFIRM_NO]],
  ["weak_yes", ["ji", "जी", "ho", "हो"]],
]);

export const REPEAT = phraseTable<true>([
  [
    true,
    [
      "phir se", "fir se", "phir bolo", "phir boliye", "phir se boliye", "phir se puchiye", "dobara", "dubara", "dobaara",
      "ek baar aur", "ek bar aur", "ek baar phir", "kya bola", "kya kaha", "kya bole", "kya puchha", "kya poocha",
      "samajh nahi", "samjha nahi", "samjhi nahi", "samajh na", "samajh me nahi", "nahi samjha", "nahi samjhi",
      "suna nahi", "sunai nahi", "nahi suna", "sunaai nahi", "ka kahlu", "ka kahlu ho", "ka kahni", "ka kahat", "ka kahal",
      "ka bolni", "ka bolat", "ka puchhlu", "ka puchhat", "ka kahat hau", "ka kahyo", "ki kahlau", "ki kahlahu",
      "ki kahalahu", "ki kahlaun", "ki bajlau", "ki bajlahu", "bujhal nai", "nai bujhlaun", "repeat", "again", "pardon",
      "फिर से", "दोबारा", "समझ नहीं", "क्या कहा", "क्या बोला", "सुना नहीं", "का कहलू", "का कहनी", "की कहलहुं",
    ],
  ],
]);

export const DONT_KNOW = phraseTable<true>([
  [
    true,
    [
      "pata nahi", "nahi pata", "pata na", "na pata", "ka pata", "maloom nahi", "malum nahi", "maloom na", "nahi maloom",
      "yaad nahi", "yad nahi", "yaad na", "nahi yaad", "jaanat nahi", "nai pata", "nai bujhal", "dont know", "don't know",
      "shayad", "sayad", "lagta hai", "पता नहीं", "नहीं पता", "मालूम नहीं", "याद नहीं", "शायद",
    ],
  ],
]);

export const CORRECTION_MARKERS = phraseTable<true>([
  [
    true,
    [
      "galat", "galt", "galti", "wrong", "nahi", "nahin", "na", "badal", "badlo", "badal do", "change", "sudhar",
      "sudhaar", "actually", "asal me", "matlab", "sorry", "गलत", "नहीं", "बदल",
    ],
  ],
]);

export const FIELD_MENTIONS = phraseTable<FieldId>([
  ["age", ["umar", "umr", "umra", "umir", "age", "उम्र", "उमर", "उमिर"]],
  ["full_name", ["naam", "nam", "name", "नाम"]],
  ["phone", ["number", "nambar", "numbar", "mobile", "phone", "fon", "नंबर", "नम्बर", "मोबाइल", "फोन"]],
  ["village", ["gaon", "gaanv", "gav", "gaw", "village", "gram", "गाँव", "गांव", "ग्राम"]],
  ["lmp_date", ["mahwari", "mahvari", "masik", "period", "mc", "lmp", "माहवारी", "मासिक"]],
  ["hb_level", ["hb", "hemoglobin", "himoglobin", "heemoglobin", "khoon ki jaanch", "khoon ki janch", "हीमोग्लोबिन", "एचबी"]],
]);

export const ZERO_COUNT = phraseTable<true>([
  [
    true,
    [
      "koi nahi", "ek bhi nahi", "kabhi nahi", "pehli baar", "pahli baar", "pehli bar", "pahli bar", "pahila baar",
      "pehla bachcha", "pahla bachcha", "pahila bachcha", "koi bachcha nahi", "kauno na", "ekko na", "ego na",
      "पहली बार", "कोई नहीं", "पहला बच्चा", "एक भी नहीं",
    ],
  ],
]);

const NONE = [
  "koi nahi", "kuch nahi", "kuchh nahi", "kuch bhi nahi", "kuchh bhi nahi", "koi dikkat nahi", "koi taklif nahi",
  "koi taklaf nahi", "koi pareshani nahi", "koi problem nahi", "sab theek", "sab thik", "sab normal", "normal delivery",
  "normal hua", "kauno dikkat nahi", "kauno dikkat na", "kauno na", "kuchu na", "kuch na", "kuchh na", "none", "nothing",
  "aisa kuch nahi", "aisan kuchu na", "pehla bachcha", "pahla bachcha", "pahila bachcha", "pehli baar", "pahli baar",
  "कुछ नहीं", "कोई नहीं", "कोई दिक्कत नहीं", "सब ठीक",
];

const NEGATION = ["nahi", "nahin", "nai", "na", "naa", "naahi", "naahin", "no", "not", "नहीं", "नही", "ना", "नाहीं"];

export type ChoiceTag = { readonly id: string } | "none" | "neg";

function choiceTable(groups: ReadonlyArray<readonly [string, readonly string[]]>) {
  return phraseTable<ChoiceTag>([...groups.map(([id, words]) => [{ id }, words] as const), ["none", NONE], ["neg", NEGATION]]);
}

export const DANGER_SIGN_PHRASES = choiceTable([
  ["bleeding", ["khoon", "khun", "khoon aa", "khoon aana", "khoon gir", "khun gir", "khoon nikal", "bleeding", "blood", "rakt", "rakt srav", "lahu", "खून", "रक्त"]],
  [
    "severe_headache",
    [
      "sir dard", "sar dard", "sir me dard", "sar me dard", "sir mein dard", "sar mein dard", "sir dukh", "sir dukhta",
      "sir phat", "kapar dard", "kapaar dard", "kapar piraat", "kapaar piraat", "kapar pirata", "kapaar bahut piraat",
      "kapar bahut piraat", "mathe me dard", "matha dard", "mathva dukhat", "headache", "dhundhla", "dhundla",
      "dhundhla dikh", "aankh ke aage andhera", "aankh ke saamne andhera", "aankhon ke aage andhera", "andhera",
      "सिरदर्द", "सिर दर्द", "सिर में दर्द", "धुंधला", "अंधेरा",
    ],
  ],
  ["swelling", ["sujan", "soojan", "sujaan", "sooj", "suj gaya", "sujal", "phool gaya", "phul gaya", "phool gaye", "phool", "swelling", "सूजन", "फूल गए", "फूल गया"]],
  ["fever", ["bukhar", "bukhaar", "bokhar", "jwar", "jvar", "taap", "fever", "badan garam", "बुखार", "ज्वर", "ताप"]],
  [
    "reduced_movement",
    [
      "bachcha kam hil", "kam hil", "kam hilta", "kam hilat", "hilna kam", "hilta kam", "halchal kam", "harkat kam",
      "hil nahi", "nahi hil", "hilta nahi", "hilat nahi", "hil na", "na hilat", "movement kam", "harkat nahi",
      "बच्चा कम हिल", "कम हिल", "हिल नहीं", "हिलता नहीं", "नहीं हिल",
    ],
  ],
  [
    "abdominal_pain",
    [
      "pet dard", "pet me dard", "pet mein dard", "pet me tej dard", "pet me bahut dard", "pet dukh", "pet piraat",
      "pet pirata", "pet me marod", "pet mein pain", "stomach pain", "पेट दर्द", "पेट में दर्द",
    ],
  ],
]);

export const COMPLICATION_PHRASES = choiceTable([
  [
    "c_section",
    [
      "operation", "opreshan", "aparesan", "apreshan", "oparesan", "bada operation", "siseriyan", "sizerian", "cesarean",
      "caesarean", "c section", "pet chir", "pet chira", "pet kata", "ऑपरेशन", "आपरेशन", "सिजेरियन",
    ],
  ],
  [
    "stillbirth",
    [
      "mara hua bachcha", "mara bachcha", "bachcha mara hua", "mara hua", "mara hua paida", "mual bachcha", "mua bachcha",
      "maral bachcha", "stillbirth", "pet me hi mar", "bachcha mar gaya", "मरा हुआ", "मरा बच्चा",
    ],
  ],
  ["miscarriage", ["garbh gir", "bachcha gir", "gir gaya", "gir gail", "gir gayil", "pet gir", "garbhpat", "garbhpaat", "miscarriage", "safai", "गर्भ गिर", "गिर गया"]],
  [
    "heavy_bleeding",
    [
      "bahut khoon", "zyada khoon", "jyada khoon", "khoon bahut", "khoon jyada", "khoon zyada", "khoon chadhana",
      "khoon chadha", "khoon chadhaya", "bahut khun", "jyada khun", "heavy bleeding", "ज्यादा खून", "बहुत खून",
    ],
  ],
]);

export const CONTRACEPTION_PHRASES = choiceTable([
  ["condom", ["condom", "kandom", "kondom", "nirodh", "निरोध", "कंडोम"]],
  ["pill", ["goli", "goliyan", "goliya", "pill", "pills", "mala d", "mala", "chhaya", "saheli", "गोली", "माला डी", "माला", "छाया"]],
  ["iud", ["copper t", "kopar t", "copper ti", "kapar ti", "kopar ti", "copper", "iud", "cu t", "chhalla", "challa", "loop", "कॉपर टी", "कापर टी", "कॉपर"]],
  ["injection", ["injection", "injekshan", "injection lagta", "sui", "tika", "teeka", "antara", "अंतरा", "इंजेक्शन", "सुई", "टीका"]],
  [
    "sterilization",
    [
      "nasbandi", "nasbandee", "operation karwa", "operation karvaya", "operation karwaya", "band karwa", "bandh karwa",
      "operation", "sterilization", "tubectomy", "नसबंदी", "ऑपरेशन",
    ],
  ],
]);

export const YES_CUES: Partial<Record<FieldId, PhraseTable<true>>> = {
  is_pregnant: phraseTable([
    [true, ["pregnant", "pet se", "pet sa", "umeed se", "ummid se", "garbh se", "garbhvati", "bachcha hone wala", "din chadh", "pet me bachcha", "पेट से", "गर्भवती", "उम्मीद से"]],
  ]),
  jsy_bank_account: phraseTable([[true, ["khata", "khaata", "account", "passbook", "खाता", "अकाउंट"]]]),
  wants_pregnancy_next_year: phraseTable([[true, ["chahiye", "chahte", "chahti", "chahi", "chaahi", "चाहिए", "चाहते", "चाहती"]]]),
};

export const NAME_FILLER = new Set(
  [
    "mera", "meri", "mere", "hamar", "hamaar", "hamra", "humra", "hamro", "hamaar", "humar", "naam", "nam", "name", "hai", "he",
    "h", "ba", "bate", "ji", "hun", "hoon", "hu", "achhi", "chhi", "chhai", "se", "ka", "ke", "ki", "ko", "is", "my", "i", "am",
    "mai", "main", "me", "haan", "ha", "nahi", "galat", "sahi", "likh", "likho", "lijiye", "bolte", "kehte", "kahte", "pukarte",
    "log", "sab", "to", "toh", "hamke", "humko", "mujhe", "aur", "bhi", "kahela", "kahelan", "बा", "मेरा", "मेरी", "हमार",
    "हमारा", "नाम", "है", "जी", "हूँ", "हूं", "का", "की", "के", "हाँ", "नहीं", "गलत", "सही", "तो",
  ].map((w) => skeleton(normalize(w))),
);

export const VILLAGE_FILLER = new Set(
  [
    ...NAME_FILLER,
    ...[
      "gaon", "gaanv", "gav", "gaw", "village", "gram", "rahte", "rehte", "rahti", "rehti", "rahela", "rahe", "raheli",
      "rahila", "rahit", "rahat", "hain", "hum", "ham", "hamni", "hamman", "wala", "wali", "mein", "ma", "mae", "paas", "pas",
      "ke paas", "bani", "hai", "hamara", "gaon ka", "से", "हैं", "हम", "रहते", "रहती", "रहित", "गाँव", "गांव", "ग्राम",
      "में", "मा", "पास", "वाला",
    ],
  ].map((w) => skeleton(normalize(w))),
);

export const PLACE_STOPS = new Set(
  ["jila", "zila", "district", "block", "thana", "tehsil", "tahsil", "post", "जिला", "ज़िला", "ब्लॉक", "तहसील", "थाना"].map((w) =>
    skeleton(normalize(w)),
  ),
);
