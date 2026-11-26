import { describe, expect, it } from "vitest";
import type { ExtractRequest, FieldId } from "../contracts";
import { ruleExtractor } from "./index";
import { NUMBER_WORDS, findNumbers } from "./numbers";
import { prepare } from "./text";

const NOW = new Date("2026-11-26T06:30:00Z");

function run(activeField: FieldId, transcript: string, awaiting: ExtractRequest["awaiting"] = "answer", answered: ExtractRequest["answered"] = {}) {
  return ruleExtractor.analyze({ sessionId: "t", activeField, awaiting, transcript, answered, recentTurns: [] }, NOW);
}

const valueOf = (field: FieldId, transcript: string) => {
  const { result } = run(field, transcript);
  return result.intent === "answer" ? result.value.value : result.intent;
};

describe("yes and no", () => {
  it.each([
    ["haan", true], ["ha", true], ["haanji", true], ["ji", true], ["ji haan", true], ["ho", true], ["hau", true], ["hav", true],
    ["bilkul", true], ["हाँ", true], ["हां जी", true], ["जी", true], ["हौ", true], ["हव", true],
    ["nahi", false], ["nahin", false], ["na", false], ["naa", false], ["nai", false], ["naahin", false], ["ji nahi", false],
    ["nahi ji", false], ["ना", false], ["नहीं", false], ["नही", false], ["नाहीं", false],
  ])("%s", (transcript, expected) => {
    expect(valueOf("is_pregnant", transcript)).toBe(expected);
  });

  it("lets the last stance win inside one utterance", () => {
    expect(valueOf("is_pregnant", "haan... nahi nahi")).toBe(false);
    expect(valueOf("jsy_bank_account", "nahi... haan haan, khata hai")).toBe(true);
    expect(run("is_pregnant", "haan... nahi nahi").confidence).toBe(0.7);
  });

  it("reads negated cue phrases and Bhojpuri ho", () => {
    expect(valueOf("is_pregnant", "ho, pet se bani")).toBe(true);
    expect(valueOf("is_pregnant", "pet se nahi hai")).toBe(false);
    expect(valueOf("wants_pregnancy_next_year", "abhi nahi chahiye")).toBe(false);
    expect(valueOf("using_contraception", "haan goli khati hun")).toBe(true);
  });

  it("returns unclear when the speaker does not know", () => {
    expect(run("is_pregnant", "pata nahi").result).toEqual({ intent: "unclear", heard: "pata nahi", reason: "speaker is not sure" });
  });
});

describe("numbers", () => {
  it.each(NUMBER_WORDS.flatMap(([value, words]) => words.map((w) => [w, value] as const)))("%s is %d", (word, value) => {
    expect(findNumbers(prepare(word).keys).map((n) => n.value)).toEqual([value]);
  });

  it.each([
    ["saadhe nau", 9.5], ["sava das", 10.25], ["paune gyarah", 10.75], ["dedh", 1.5], ["dhai", 2.5], ["das point do", 10.2],
    ["nau point paanch", 9.5], ["gyarah dashamlav do paanch", 11.25], ["साढ़े आठ", 8.5], ["ek sau", 100], ["११.४", 11.4], ["9.5", 9.5],
  ])("%s is %d", (spoken, value) => {
    expect(findNumbers(prepare(spoken).keys).map((n) => n.value)).toEqual([value]);
  });

  it("extracts ages and haemoglobin inside their ranges", () => {
    expect(valueOf("age", "chhabbis baris ke bani")).toBe(26);
    expect(valueOf("age", "मेरी उम्र २४ साल है")).toBe(24);
    expect(valueOf("age", "pachchis... nahi nahi sattais")).toBe(27);
    expect(valueOf("hb_level", "saadhe nau aaya tha")).toBe(9.5);
    expect(valueOf("hb_level", "HB das point do hai")).toBe(10.2);
    expect(valueOf("prior_pregnancies", "pehli baar hai")).toBe(0);
    expect(run("age", "abhi bachcha ro raha hai, ek minute").result).toEqual({
      intent: "unclear",
      heard: "abhi bachcha ro raha hai, ek minute",
      reason: "no number between 13 and 55",
    });
  });

  it("scores a clean digit answer above the LLM skip line and a self correction below it", () => {
    expect(run("age", "24").confidence).toBe(0.85);
    expect(run("age", "chhabbis").confidence).toBe(0.8);
    expect(run("age", "pachchis nahi sattais").confidence).toBe(0.65);
  });
});

describe("phone", () => {
  it.each([
    ["नौ आठ सात छह पाँच चार तीन दो एक शून्य", "9876543210"],
    ["mera number 98390 44127 hai", "9839044127"],
    ["nau chaar double five, saat do, teen aath ek ek", "9455723811"],
    ["+91 94150 12345", "9415012345"],
    ["zero nau aath sau? nahi", "unclear"],
    ["98390 4412", "unclear"],
  ])("%s", (transcript, expected) => {
    expect(valueOf("phone", transcript)).toBe(expected);
  });
});

describe("lmp dates against 2026-11-26 IST", () => {
  it.each([
    ["do mahine pehle", "2026-09-26"],
    ["teen hafta pahile", "2026-11-05"],
    ["das din pehle", "2026-11-16"],
    ["dedh mahina ho gail", "2026-10-12"],
    ["12 सितंबर को", "2026-09-12"],
    ["12 march", "2026-03-12"],
    ["pichhle mahine ki paanch tarikh", "2026-10-05"],
    ["is mahine ki 3 tarikh", "2026-11-03"],
    ["28 tarikh ko", "2026-10-28"],
    ["5/10/2026", "2026-10-05"],
    ["05-10-26", "2026-10-05"],
    ["30 december", "unclear"],
    ["pata nahi", "unclear"],
  ])("%s", (transcript, expected) => {
    expect(valueOf("lmp_date", transcript)).toBe(expected);
  });

  it("uses the India calendar day, not UTC", () => {
    const lateEvening = ruleExtractor.analyze(
      { sessionId: "t", activeField: "lmp_date", awaiting: "answer", transcript: "das din pehle", answered: {}, recentTurns: [] },
      new Date("2026-11-25T20:00:00Z"),
    );
    expect(lateEvening.result).toMatchObject({ value: { kind: "date", value: "2026-11-16" } });
  });
});

describe("choice synonyms", () => {
  it.each([
    ["khoon aa raha hai", ["bleeding"]],
    ["kapaar bahut piraat ba aur aankh ke aage andhera", ["severe_headache"]],
    ["hath pair phool gaye", ["swelling"]],
    ["teen din se bukhar hai", ["fever"]],
    ["bukhar nahi hai, lekin bachcha kam hil raha hai", ["reduced_movement"]],
    ["bachcha nahi hil raha", ["reduced_movement"]],
    ["pet me tej dard hai aur khoon bhi", ["bleeding", "abdominal_pain"]],
    ["nahi, koi dikkat nahi hai", ["none"]],
    ["sir dard nahi, pet dard hai", ["abdominal_pain"]],
    ["na bukhar na sujan, bas pet dard", ["abdominal_pain"]],
  ])("danger: %s", (transcript, expected) => {
    expect(valueOf("danger_signs", transcript)).toEqual(expected);
  });

  it.each([
    ["pichhli baar operation se bachcha hua tha", ["c_section"]],
    ["ek bachcha mara hua paida hua tha", ["stillbirth"]],
    ["ek baar bachcha gir gaya tha, aur pichhli delivery me bahut khoon gaya", ["miscarriage", "heavy_bleeding"]],
    ["pehla bachcha hai", ["none"]],
  ])("complications: %s", (transcript, expected) => {
    expect(valueOf("previous_complications", transcript)).toEqual(expected);
  });

  it.each([
    ["nirodh", "condom"],
    ["mala d khati hun", "pill"],
    ["copper T lagwaya hai", "iud"],
    ["antara ka sui lagwati hun", "injection"],
    ["nasbandi karwa li", "sterilization"],
    ["कॉपर टी", "iud"],
  ])("contraception: %s", (transcript, expected) => {
    expect(valueOf("contraception_method", transcript)).toBe(expected);
  });

  it("drops confidence when symptom words are left unmatched", () => {
    const { result, confidence } = run("danger_signs", "haan, pair me sujan hai aur sir me bahut dard rehta hai");
    expect(result).toMatchObject({ value: { kind: "multi_choice", value: ["swelling"] } });
    expect(confidence).toBe(0.65);
  });
});

describe("names and villages", () => {
  it.each([
    ["full_name", "मेरा नाम सुनीता देवी है", "सुनीता देवी"],
    ["full_name", "hamar naam rinku kumari ba", "Rinku Kumari"],
    ["village", "हम रामपुर गाँव मा रहित है", "रामपुर"],
    ["village", "village ka naam Belwa hai, district Gonda", "Belwa"],
    ["full_name", "mera naam Sunita hai, umar 24", "Sunita"],
  ] as const)("%s: %s", (field, transcript, expected) => {
    expect(run(field, transcript)).toEqual({
      result: { intent: "answer", field, value: { kind: "text", value: expected }, confidence: 0.6, heard: transcript },
      confidence: 0.6,
    });
  });
});

describe("confirm, repeat and correction intents", () => {
  it.each([
    ["haan sahi hai", true], ["theek", true], ["ha, thik ba", true], ["ji haan", true], ["galat nahi hai", true],
    ["nahi galat hai", false], ["galat", false], ["nahi", false], ["sahi nahi hai", false],
  ])("confirm: %s", (transcript, accepted) => {
    expect(run("age", transcript, "confirm").result).toEqual({ intent: "confirm", accepted, heard: transcript });
  });

  it.each(["phir se boliye", "samajh nahi aaya", "ka kahlu", "ka kahlu? samajh na aail", "ki kahlahu?", "dobara bataiye", "फिर से बोलिए"])(
    "repeat: %s",
    (transcript) => {
      expect(run("hb_level", transcript).result).toEqual({ intent: "repeat_request", heard: transcript });
    },
  );

  it("turns a rejection with a value into a correction of the field being confirmed", () => {
    expect(run("age", "nahi, sattais hai", "confirm").result).toEqual({
      intent: "correction",
      field: "age",
      value: { kind: "number", value: 27 },
      confidence: 0.75,
      heard: "nahi, sattais hai",
    });
  });

  it("routes a correction that names another field to that field", () => {
    expect(run("hb_level", "umar galat hai, 26 hai").result).toEqual({
      intent: "correction",
      field: "age",
      value: { kind: "number", value: 26 },
      confidence: 0.75,
      heard: "umar galat hai, 26 hai",
    });
    expect(run("phone", "naam galat hai, Sunita Devi hai", "answer", { full_name: { kind: "text", value: "Sunita" } }).result).toMatchObject({
      intent: "correction",
      field: "full_name",
      value: { kind: "text", value: "Sunita Devi" },
    });
  });

  it("does not treat a mention of the active field as a correction", () => {
    expect(run("age", "meri umar 26 hai").result).toMatchObject({ intent: "answer", field: "age" });
  });
});

describe("ruleExtractor as an Extractor", () => {
  it("returns the analysis result", async () => {
    await expect(
      ruleExtractor.extract({ sessionId: "t", activeField: "age", awaiting: "answer", transcript: "  24 saal ", answered: {}, recentTurns: [] }),
    ).resolves.toEqual({ intent: "answer", field: "age", value: { kind: "number", value: 24 }, confidence: 0.85, heard: "24 saal" });
  });

  it("calls an empty transcript unclear with high confidence so the server skips the LLM", () => {
    expect(run("age", "  ")).toEqual({ result: { intent: "unclear", heard: "", reason: "empty transcript" }, confidence: 0.9 });
  });
});
