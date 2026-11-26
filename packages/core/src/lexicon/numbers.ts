import { normalize, skeleton } from "./text";

export const NUMBER_WORDS: ReadonlyArray<readonly [number, readonly string[]]> = [
  [0, ["shunya", "sunya", "shoonya", "zero", "jiro", "sifar", "शून्य", "जीरो", "ज़ीरो"]],
  [1, ["ek", "one", "एक"]],
  [2, ["do", "dui", "du", "two", "दो", "दुई"]],
  [3, ["teen", "tin", "three", "तीन"]],
  [4, ["chaar", "char", "four", "चार"]],
  [5, ["paanch", "panch", "paach", "five", "पाँच", "पांच"]],
  [6, ["chhah", "chhe", "chha", "chhau", "chah", "che", "six", "छह", "छः", "छे", "छौ"]],
  [7, ["saat", "seven", "सात"]],
  [8, ["aath", "eight", "आठ"]],
  [9, ["nau", "nine", "नौ"]],
  [10, ["das", "dus", "ten", "दस"]],
  [11, ["gyarah", "gyaarah", "gyara", "igyarah", "egyarah", "eleven", "ग्यारह"]],
  [12, ["baarah", "barah", "bara", "twelve", "बारह"]],
  [13, ["terah", "tera", "thirteen", "तेरह"]],
  [14, ["chaudah", "chauda", "chaudha", "fourteen", "चौदह"]],
  [15, ["pandrah", "pandra", "pandhra", "fifteen", "पंद्रह", "पन्द्रह"]],
  [16, ["solah", "sola", "sixteen", "सोलह"]],
  [17, ["satrah", "satra", "seventeen", "सत्रह"]],
  [18, ["atharah", "athara", "athaarah", "eighteen", "अठारह"]],
  [19, ["unnis", "unnees", "unees", "unis", "nineteen", "उन्नीस"]],
  [20, ["bees", "bis", "twenty", "बीस"]],
  [21, ["ikkis", "ikkees", "ekkis", "इक्कीस"]],
  [22, ["baais", "bais", "baees", "बाईस"]],
  [23, ["teis", "teyis", "tewis", "तेईस"]],
  [24, ["chaubis", "chaubees", "chaubis", "चौबीस"]],
  [25, ["pachchis", "pacchis", "pachis", "pachees", "पच्चीस"]],
  [26, ["chhabbis", "chabbis", "chhabis", "chabis", "छब्बीस"]],
  [27, ["sattais", "sattaees", "sataees", "sattaais", "सत्ताईस"]],
  [28, ["atthais", "athais", "atthaees", "अट्ठाईस", "अठाईस"]],
  [29, ["untis", "untees", "unatis", "unatees", "उनतीस"]],
  [30, ["tees", "tis", "thirty", "तीस"]],
  [31, ["ikattis", "iktis", "ikatees", "इकतीस", "इकत्तीस"]],
  [32, ["battis", "battees", "बत्तीस"]],
  [33, ["taintis", "taintees", "tetis", "तैंतीस"]],
  [34, ["chautis", "chauntis", "chauntees", "चौंतीस"]],
  [35, ["paintis", "paintees", "pentis", "पैंतीस"]],
  [36, ["chhattis", "chattis", "chhattees", "छत्तीस"]],
  [37, ["saintis", "saintees", "सैंतीस"]],
  [38, ["artis", "adtis", "aratis", "artees", "अड़तीस"]],
  [39, ["untalis", "untaalis", "unchalis", "उनतालीस"]],
  [40, ["chalis", "chaalis", "chalees", "forty", "चालीस"]],
  [41, ["iktalis", "iktaalis", "इकतालीस"]],
  [42, ["bayalis", "byalis", "bayaalis", "बयालीस"]],
  [43, ["taintalis", "tentalis", "तैंतालीस"]],
  [44, ["chavalis", "chauvalis", "chaualis", "चवालीस", "चौवालीस"]],
  [45, ["paintalis", "pentalis", "पैंतालीस"]],
  [46, ["chhiyalis", "chhiyaalis", "छियालीस"]],
  [47, ["saintalis", "सैंतालीस"]],
  [48, ["artalis", "adtalis", "अड़तालीस"]],
  [49, ["unchas", "unchaas", "उनचास"]],
  [50, ["pachas", "pachaas", "fifty", "पचास"]],
  [51, ["ikyavan", "ikyaavan", "इक्यावन"]],
  [52, ["bavan", "baavan", "बावन"]],
  [53, ["tirpan", "tirepan", "तिरपन", "तिरेपन"]],
  [54, ["chauvan", "चौवन"]],
  [55, ["pachpan", "पचपन"]],
  [56, ["chhappan", "छप्पन"]],
  [57, ["sattavan", "सत्तावन"]],
  [58, ["atthavan", "अट्ठावन"]],
  [59, ["unsath", "unsaath", "उनसठ"]],
  [60, ["saath", "sixty", "साठ"]],
  [61, ["iksath", "iksaath", "इकसठ"]],
  [62, ["basath", "baasath", "बासठ"]],
  [63, ["tirsath", "tirsaath", "तिरसठ"]],
  [64, ["chausath", "chaunsath", "चौंसठ"]],
  [65, ["painsath", "पैंसठ"]],
  [66, ["chhiyasath", "छियासठ"]],
  [67, ["sadsath", "sarsath", "सड़सठ"]],
  [68, ["adsath", "arsath", "अड़सठ"]],
  [69, ["unhattar", "उनहत्तर"]],
  [70, ["sattar", "seventy", "सत्तर"]],
  [71, ["ikhattar", "इकहत्तर"]],
  [72, ["bahattar", "बहत्तर"]],
  [73, ["tihattar", "तिहत्तर"]],
  [74, ["chauhattar", "चौहत्तर"]],
  [75, ["pachhattar", "पचहत्तर"]],
  [76, ["chhihattar", "छिहत्तर"]],
  [77, ["satattar", "sathattar", "सतहत्तर"]],
  [78, ["athattar", "अठहत्तर"]],
  [79, ["unasi", "unaasi", "उन्यासी", "उनासी"]],
  [80, ["assi", "eighty", "अस्सी"]],
  [81, ["ikyasi", "इक्यासी"]],
  [82, ["bayasi", "बयासी"]],
  [83, ["tirasi", "तिरासी"]],
  [84, ["chaurasi", "चौरासी"]],
  [85, ["pachasi", "पचासी"]],
  [86, ["chhiyasi", "छियासी"]],
  [87, ["sattasi", "सत्तासी"]],
  [88, ["atthasi", "अट्ठासी"]],
  [89, ["navasi", "नवासी"]],
  [90, ["nabbe", "ninety", "नब्बे"]],
  [91, ["ikyanve", "इक्यानवे"]],
  [92, ["banve", "baanve", "बानवे"]],
  [93, ["tiranve", "तिरानवे"]],
  [94, ["chauranve", "चौरानवे"]],
  [95, ["pachanve", "पचानवे"]],
  [96, ["chhiyanve", "छियानवे"]],
  [97, ["sattanve", "सत्तानवे"]],
  [98, ["atthanve", "अट्ठानवे"]],
  [99, ["ninyanve", "निन्यानवे"]],
  [100, ["sau", "hundred", "सौ"]],
];

const FIXED_FRACTIONS: ReadonlyArray<readonly [number, readonly string[]]> = [
  [0.5, ["aadha", "adha", "आधा"]],
  [1.5, ["dedh", "derh", "dedhh", "डेढ़", "डेढ"]],
  [2.5, ["dhai", "dhaai", "adhai", "ढाई", "अढ़ाई"]],
];

const PREFIX_FRACTIONS: ReadonlyArray<readonly [number, readonly string[]]> = [
  [0.5, ["saadhe", "sadhe", "sarhe", "saade", "साढ़े", "साढे"]],
  [0.25, ["sava", "savaa", "sawa", "सवा"]],
  [-0.25, ["paune", "pone", "paune", "पौने"]],
];

const DECIMAL_MARKERS = ["point", "pt", "dashamlav", "dasamlav", "दशमलव", "पॉइंट", "प्वाइंट"];

function keyMap(entries: ReadonlyArray<readonly [number, readonly string[]]>): Map<string, number> {
  const map = new Map<string, number>();
  for (const [value, words] of entries) for (const w of words) map.set(skeleton(normalize(w)), value);
  return map;
}

export const WORD_VALUES = keyMap(NUMBER_WORDS);
const FIXED = keyMap(FIXED_FRACTIONS);
const PREFIX = keyMap(PREFIX_FRACTIONS);
const DECIMAL = new Set(DECIMAL_MARKERS.map((w) => skeleton(normalize(w))));
const HUNDRED = skeleton("sau");

export interface NumberMention {
  readonly value: number;
  readonly start: number;
  readonly end: number;
  readonly spoken: boolean;
}

function literal(key: string | undefined): { value: number; spoken: boolean } | null {
  if (key === undefined) return null;
  if (/^\d+(\.\d+)?$/.test(key)) return { value: Number(key), spoken: false };
  const word = WORD_VALUES.get(key);
  return word === undefined ? null : { value: word, spoken: true };
}

function digitOf(key: string | undefined): string | null {
  if (key === undefined) return null;
  if (/^\d+$/.test(key)) return key;
  const word = WORD_VALUES.get(key);
  return word !== undefined && word < 10 ? String(word) : null;
}

export function findNumbers(keys: readonly string[]): NumberMention[] {
  const out: NumberMention[] = [];
  let i = 0;
  while (i < keys.length) {
    const key = keys[i] as string;
    const fixed = FIXED.get(key);
    if (fixed !== undefined) {
      out.push({ value: fixed, start: i, end: i + 1, spoken: true });
      i += 1;
      continue;
    }
    const delta = PREFIX.get(key);
    const afterPrefix = delta === undefined ? null : literal(keys[i + 1]);
    if (delta !== undefined && afterPrefix) {
      out.push({ value: afterPrefix.value + delta, start: i, end: i + 2, spoken: true });
      i += 2;
      continue;
    }
    const base = literal(key);
    if (!base) {
      i += 1;
      continue;
    }
    let value = base.value;
    let end = i + 1;
    if (keys[end] === HUNDRED && base.spoken && value > 0 && value < 10) {
      value *= 100;
      end += 1;
    }
    if (DECIMAL.has(keys[end] ?? "") && Number.isInteger(value)) {
      let digits = "";
      let j = end + 1;
      for (let d = digitOf(keys[j]); d !== null && d.length === 1; d = digitOf(keys[j])) {
        digits += d;
        j += 1;
      }
      if (digits) {
        value = Number(`${value}.${digits}`);
        end = j;
      }
    }
    out.push({ value, start: i, end, spoken: base.spoken });
    i = end;
  }
  return out;
}

const REPEATERS: ReadonlyMap<string, number> = new Map([
  ...["double", "dabal", "dubal", "dabbal", "डबल"].map((w) => [skeleton(normalize(w)), 2] as const),
  ...["triple", "tripal", "tirpal", "ट्रिपल"].map((w) => [skeleton(normalize(w)), 3] as const),
]);

export interface PhoneDigits {
  readonly digits: string;
  readonly spoken: boolean;
}

export function collectPhoneDigits(keys: readonly string[]): PhoneDigits {
  let digits = "";
  let spoken = false;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i] as string;
    if (/^\d+$/.test(key)) {
      digits += key;
      continue;
    }
    const times = REPEATERS.get(key);
    if (times !== undefined) {
      const next = digitOf(keys[i + 1]);
      if (next !== null && next.length === 1) {
        digits += next.repeat(times);
        spoken = spoken || !/^\d$/.test(keys[i + 1] ?? "");
        i += 1;
      }
      continue;
    }
    const word = WORD_VALUES.get(key);
    if (word !== undefined && word < 100) {
      digits += String(word);
      spoken = true;
    }
  }
  return { digits, spoken };
}

export function toMobile(digits: string): string | null {
  const local =
    digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}
