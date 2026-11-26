import { describe, expect, it } from "vitest";
import type { ExtractionResult, FieldId, FieldValue, FormState, Transition } from "../contracts";
import { engine } from "./index";

const NOW = "2026-11-26T10:00:00+05:30";

const text = (value: string): FieldValue => ({ kind: "text", value });
const num = (value: number): FieldValue => ({ kind: "number", value });
const yes = (value: boolean): FieldValue => ({ kind: "yes_no", value });
const phone = (value: string): FieldValue => ({ kind: "phone", value });
const date = (value: string): FieldValue => ({ kind: "date", value });
const choice = (value: string): FieldValue => ({ kind: "choice", value });
const multi = (...value: string[]): FieldValue => ({ kind: "multi_choice", value });

const answer = (field: FieldId, value: FieldValue, confidence = 0.95): ExtractionResult => ({
  intent: "answer",
  field,
  value,
  confidence,
  heard: "",
});
const correction = (field: FieldId, value: FieldValue, confidence = 0.95): ExtractionResult => ({
  intent: "correction",
  field,
  value,
  confidence,
  heard: "",
});
const yesConfirm: ExtractionResult = { intent: "confirm", accepted: true, heard: "हाँ" };
const noConfirm: ExtractionResult = { intent: "confirm", accepted: false, heard: "नहीं" };

const texts = (t: Transition) => t.say.map((u) => u.text);

function run(state: FormState, ...steps: ExtractionResult[]): Transition {
  let t: Transition = { state, say: [] };
  for (const step of steps) t = engine.apply(t.state, step);
  return t;
}

const fresh = () => engine.start("s-1", NOW).state;

const intro = [
  answer("full_name", text("सीता देवी")),
  yesConfirm,
  answer("age", num(24)),
  answer("phone", phone("9876543210")),
  yesConfirm,
  answer("village", text("रामपुर")),
];

const pregnantRest = [
  answer("is_pregnant", yes(true)),
  answer("lmp_date", date("2026-09-01")),
  yesConfirm,
  answer("prior_pregnancies", num(1)),
  answer("prior_live_births", num(1)),
  answer("hb_level", num(10.5)),
  yesConfirm,
  answer("danger_signs", multi("none")),
  answer("previous_complications", multi("c_section")),
  answer("jsy_bank_account", yes(true)),
];

describe("start", () => {
  it("greets and asks the first question at revision 0", () => {
    const t = engine.start("s-1", NOW);
    expect(t.state).toEqual({
      sessionId: "s-1",
      startedAt: NOW,
      answers: {},
      pendingConfirm: null,
      activeField: "full_name",
      revision: 0,
    });
    expect(t.say).toEqual([
      { text: "नमस्ते! चलिए पंजीकरण शुरू करते हैं।", lang: "hi-IN", purpose: "status" },
      { text: "आपका पूरा नाम क्या है?", lang: "hi-IN", purpose: "question" },
    ]);
  });
});

describe("pregnant path", () => {
  it("walks all 12 fields to completion", () => {
    let state = fresh();
    const spoken: string[][] = [];
    for (const step of [...intro, ...pregnantRest]) {
      const t = engine.apply(state, step);
      spoken.push(texts(t));
      expect(t.state.revision).toBe(state.revision + 1);
      state = t.state;
    }
    expect(spoken).toEqual([
      ["नाम सीता देवी, सही है?"],
      ["ठीक है, नाम सीता देवी।", "आपकी उम्र कितनी है?"],
      ["ठीक है, उम्र 24 साल।", "आपका मोबाइल नंबर बताइए।"],
      ["मोबाइल नंबर नौ आठ सात छह पाँच चार तीन दो एक शून्य, सही है?"],
      ["ठीक है, मोबाइल नंबर नौ आठ सात छह पाँच चार तीन दो एक शून्य।", "आप किस गाँव से हैं?"],
      ["ठीक है, गाँव रामपुर।", "क्या आप अभी गर्भवती हैं?"],
      ["ठीक है, गर्भवती हाँ।", "आखिरी माहवारी किस तारीख को आई थी?"],
      ["आखिरी माहवारी 1 सितंबर 2026, सही है?"],
      ["ठीक है, आखिरी माहवारी 1 सितंबर 2026।", "इससे पहले आप कितनी बार गर्भवती हुई हैं?"],
      ["ठीक है, पहले गर्भ 1 बार।", "कितने बच्चे जीवित पैदा हुए?"],
      ["ठीक है, जीवित बच्चे 1।", "खून की जाँच में हीमोग्लोबिन कितना आया?"],
      ["हीमोग्लोबिन 10.5, सही है?"],
      [
        "ठीक है, हीमोग्लोबिन 10.5।",
        "क्या इनमें से कोई तकलीफ़ है: खून आना, तेज़ सिरदर्द, सूजन, बुखार, बच्चे का कम हिलना, या पेट में तेज़ दर्द?",
      ],
      ["ठीक है, तकलीफ़ कोई नहीं।", "पिछली गर्भावस्था में कोई दिक्कत हुई थी, जैसे ऑपरेशन, गर्भ गिरना, या ज़्यादा खून बहना?"],
      ["ठीक है, पिछली दिक्कत पहले ऑपरेशन से डिलीवरी।", "क्या आपका बैंक खाता है जिसमें जननी सुरक्षा का पैसा आ सके?"],
      [
        "ठीक है, बैंक खाता हाँ।",
        "आपकी जानकारी: नाम सीता देवी, उम्र 24 साल, मोबाइल नंबर नौ आठ सात छह पाँच चार तीन दो एक शून्य, गाँव रामपुर, गर्भवती हाँ, आखिरी माहवारी 1 सितंबर 2026, पहले गर्भ 1 बार, जीवित बच्चे 1, हीमोग्लोबिन 10.5, तकलीफ़ कोई नहीं, पिछली दिक्कत पहले ऑपरेशन से डिलीवरी, बैंक खाता हाँ।",
      ],
    ]);
    expect(state.revision).toBe(16);
    expect(state.activeField).toBe(null);
    expect(engine.isComplete(state)).toBe(true);
    expect(engine.visibleFields(state).map((f) => f.id)).toEqual([
      "full_name",
      "age",
      "phone",
      "village",
      "is_pregnant",
      "lmp_date",
      "prior_pregnancies",
      "prior_live_births",
      "hb_level",
      "danger_signs",
      "previous_complications",
      "jsy_bank_account",
    ]);
    expect(state.answers.full_name).toEqual({ value: text("सीता देवी"), confidence: 0.95, confirmed: true, heard: "" });
    expect(state.answers.age).toEqual({ value: num(24), confidence: 0.95, confirmed: false, heard: "" });
  });
});

describe("not pregnant path", () => {
  it("asks contraception questions including the method and completes", () => {
    const t = run(
      fresh(),
      ...intro,
      answer("is_pregnant", yes(false)),
      answer("using_contraception", yes(true)),
      answer("contraception_method", choice("iud")),
      answer("wants_pregnancy_next_year", yes(false)),
    );
    expect(engine.visibleFields(t.state).map((f) => f.id)).toEqual([
      "full_name",
      "age",
      "phone",
      "village",
      "is_pregnant",
      "using_contraception",
      "contraception_method",
      "wants_pregnancy_next_year",
    ]);
    expect(engine.isComplete(t.state)).toBe(true);
    expect(texts(t)[0]).toBe("ठीक है, अगले साल बच्चा नहीं।");
    expect(engine.toRecord(t.state, NOW).fields).toEqual({
      full_name: text("सीता देवी"),
      age: num(24),
      phone: phone("9876543210"),
      village: text("रामपुर"),
      is_pregnant: yes(false),
      using_contraception: yes(true),
      contraception_method: choice("iud"),
      wants_pregnancy_next_year: yes(false),
    });
  });

  it("asks the method question right after contraception is yes", () => {
    const t = run(fresh(), ...intro, answer("is_pregnant", yes(false)), answer("using_contraception", yes(true)));
    expect(t.state.activeField).toBe("contraception_method");
    expect(texts(t)).toEqual(["ठीक है, परिवार नियोजन हाँ।", "कौन सा तरीका: कंडोम, गोली, कॉपर-टी, इंजेक्शन, या नसबंदी?"]);
  });
});

describe("branch unwind", () => {
  it("flipping is_pregnant from yes to no drops pregnancy answers and asks contraception", () => {
    const before = run(fresh(), ...intro, ...pregnantRest.slice(0, 5));
    expect(Object.keys(before.state.answers)).toEqual([
      "full_name",
      "age",
      "phone",
      "village",
      "is_pregnant",
      "lmp_date",
      "prior_pregnancies",
      "prior_live_births",
    ]);
    const t = engine.apply(before.state, correction("is_pregnant", yes(false)));
    expect(texts(t)).toEqual([
      "ठीक है, गर्भवती अब नहीं, इसलिए आखिरी माहवारी, पहले गर्भ, जीवित बच्चे के जवाब हटा दिए।",
      "क्या आप अभी कोई परिवार नियोजन का तरीका अपना रही हैं?",
    ]);
    expect(Object.keys(t.state.answers)).toEqual(["full_name", "age", "phone", "village", "is_pregnant"]);
    expect(t.state.activeField).toBe("using_contraception");
    expect(t.state.revision).toBe(before.state.revision + 1);
  });

  it("hides contraception_method transitively when is_pregnant flips to yes", () => {
    const before = run(
      fresh(),
      ...intro,
      answer("is_pregnant", yes(false)),
      answer("using_contraception", yes(true)),
      answer("contraception_method", choice("pill")),
    );
    const t = engine.apply(before.state, correction("is_pregnant", yes(true)));
    expect(texts(t)).toEqual([
      "ठीक है, गर्भवती अब हाँ, इसलिए परिवार नियोजन, तरीका के जवाब हटा दिए।",
      "आखिरी माहवारी किस तारीख को आई थी?",
    ]);
    expect(engine.visibleFields(t.state).map((f) => f.id)).not.toContain("using_contraception");
    expect(engine.visibleFields(t.state).map((f) => f.id)).not.toContain("contraception_method");
    expect(t.state.answers.contraception_method).toBe(undefined);
    expect(t.state.answers.using_contraception).toBe(undefined);
  });

  it("rejects an answer for contraception_method while its parent chain is hidden", () => {
    const t = run(fresh(), ...intro, answer("is_pregnant", yes(true)));
    const ids = engine.visibleFields(t.state).map((f) => f.id);
    expect(ids).not.toContain("contraception_method");
    const r = engine.apply(t.state, answer("contraception_method", choice("pill")));
    expect(r.state).toBe(t.state);
    expect(texts(r)).toEqual(["यह सवाल अभी लागू नहीं है। आखिरी माहवारी किस तारीख को आई थी?"]);
  });

  it("a correction for a hidden field reprompts", () => {
    const before = run(fresh(), ...intro, answer("is_pregnant", yes(false)));
    const t = engine.apply(before.state, correction("hb_level", num(11)));
    expect(t.state).toBe(before.state);
    expect(texts(t)).toEqual(["यह सवाल अभी लागू नहीं है। क्या आप अभी कोई परिवार नियोजन का तरीका अपना रही हैं?"]);
  });

  it("a correction that needs confirmation unwinds only after it is confirmed", () => {
    const before = run(fresh(), ...intro, answer("is_pregnant", yes(false)), answer("using_contraception", yes(true)));
    const pending = engine.apply(before.state, correction("is_pregnant", yes(true), 0.6));
    expect(texts(pending)).toEqual(["गर्भवती हाँ, सही है?"]);
    expect(pending.state.answers.using_contraception?.value).toEqual(yes(true));
    const t = engine.apply(pending.state, yesConfirm);
    expect(texts(t)).toEqual([
      "ठीक है, गर्भवती अब हाँ, इसलिए परिवार नियोजन के जवाब हटा दिए।",
      "आखिरी माहवारी किस तारीख को आई थी?",
    ]);
    expect(t.state.answers.is_pregnant).toEqual({ value: yes(true), confidence: 0.6, confirmed: true, heard: "" });
  });
});

describe("confirmation", () => {
  it("holds name, phone and low-confidence values in pendingConfirm", () => {
    const name = engine.apply(fresh(), answer("full_name", text("  सीता   देवी ")));
    expect(name.state.pendingConfirm).toEqual({
      field: "full_name",
      candidate: { value: text("सीता देवी"), confidence: 0.95, confirmed: false, heard: "" },
    });
    expect(name.state.answers).toEqual({});
    expect(name.state.activeField).toBe("full_name");
    expect(name.say).toEqual([{ text: "नाम सीता देवी, सही है?", lang: "hi-IN", purpose: "confirm" }]);

    const ph = run(fresh(), answer("full_name", text("सीता")), yesConfirm, answer("age", num(24)), answer("phone", phone("+91 98765 43210"), 0.99));
    expect(ph.state.pendingConfirm?.candidate.value).toEqual(phone("9876543210"));
    expect(texts(ph)).toEqual(["मोबाइल नंबर नौ आठ सात छह पाँच चार तीन दो एक शून्य, सही है?"]);

    const low = run(fresh(), answer("full_name", text("सीता")), yesConfirm, answer("age", num(24), 0.6));
    expect(low.state.pendingConfirm).toEqual({
      field: "age",
      candidate: { value: num(24), confidence: 0.6, confirmed: false, heard: "" },
    });
    expect(low.state.answers.age).toBe(undefined);
    expect(texts(low)).toEqual(["उम्र 24 साल, सही है?"]);
    expect(engine.isComplete(low.state)).toBe(false);
  });

  it("rejection clears the candidate and reasks the field", () => {
    const pending = engine.apply(fresh(), answer("full_name", text("गीता")));
    const t = engine.apply(pending.state, noConfirm);
    expect(t.state.pendingConfirm).toBe(null);
    expect(t.state.answers).toEqual({});
    expect(t.state.revision).toBe(2);
    expect(t.say).toEqual([{ text: "ठीक है, फिर से बताइए। आपका पूरा नाम क्या है?", lang: "hi-IN", purpose: "reprompt" }]);
  });

  it("a new answer for the pending field replaces the candidate", () => {
    const t = run(fresh(), answer("full_name", text("गीता")), answer("full_name", text("सीता")));
    expect(t.state.pendingConfirm?.candidate.value).toEqual(text("सीता"));
    expect(texts(t)).toEqual(["नाम सीता, सही है?"]);
    const done = engine.apply(t.state, yesConfirm);
    expect(done.state.answers.full_name?.value).toEqual(text("सीता"));
    expect(done.state.answers.full_name?.confirmed).toBe(true);
  });

  it("a confident self-correction for a low-confidence pending number commits directly", () => {
    const t = run(fresh(), answer("full_name", text("सीता")), yesConfirm, answer("age", num(42), 0.5), answer("age", num(24), 0.9));
    expect(t.state.pendingConfirm).toBe(null);
    expect(t.state.answers.age?.value).toEqual(num(24));
    expect(texts(t)).toEqual(["ठीक है, उम्र 24 साल।", "आपका मोबाइल नंबर बताइए।"]);
  });

  it("an answer for another field during a pending confirm asks for the confirmation first", () => {
    const pending = engine.apply(fresh(), answer("full_name", text("सीता")));
    const t = engine.apply(pending.state, answer("village", text("रामपुर")));
    expect(t.state).toBe(pending.state);
    expect(texts(t)).toEqual(["पहले यह बताइए: नाम सीता, सही है?"]);
  });

  it("confirm with nothing pending repeats the question without changing state", () => {
    const s = fresh();
    const t = engine.apply(s, yesConfirm);
    expect(t.state).toBe(s);
    expect(texts(t)).toEqual(["आपका पूरा नाम क्या है?"]);
  });
});

describe("validation", () => {
  const atAge = () => run(fresh(), answer("full_name", text("सीता")), yesConfirm).state;

  it("out-of-range number reprompts without changing state", () => {
    const s = atAge();
    const t = engine.apply(s, answer("age", num(70)));
    expect(t.state).toBe(s);
    expect(t.say).toEqual([
      { text: "यह संख्या 13 से 55 के बीच होनी चाहिए। आपकी उम्र कितनी है?", lang: "hi-IN", purpose: "reprompt" },
    ]);
  });

  it("rejects a wrong kind, a bad phone, a bad choice id and an empty name", () => {
    const s = atAge();
    expect(texts(engine.apply(s, answer("age", text("चौबीस"))))).toEqual([
      "यह जवाब इस सवाल से मेल नहीं खाता। आपकी उम्र कितनी है?",
    ]);
    expect(texts(engine.apply(s, answer("phone", phone("5876543210"))))).toEqual([
      "मोबाइल नंबर दस अंकों का होता है और 6, 7, 8 या 9 से शुरू होता है। आपका मोबाइल नंबर बताइए।",
    ]);
    expect(texts(engine.apply(s, answer("phone", phone("98765"))))[0]).toMatch(/^मोबाइल नंबर दस अंकों/);
    expect(texts(engine.apply(fresh(), answer("full_name", text("   "))))).toEqual(["जवाब सुनाई नहीं दिया। आपका पूरा नाम क्या है?"]);
    const atMethod = run(fresh(), ...intro, answer("is_pregnant", yes(false)), answer("using_contraception", yes(true))).state;
    expect(texts(engine.apply(atMethod, answer("contraception_method", choice("magic"))))).toEqual([
      "यह विकल्प सूची में नहीं है। कौन सा तरीका: कंडोम, गोली, कॉपर-टी, इंजेक्शन, या नसबंदी?",
    ]);
  });

  it("rejects malformed, future and too-old LMP dates and accepts the 10 month boundary", () => {
    const s = run(fresh(), ...intro, answer("is_pregnant", yes(true))).state;
    const q = "आखिरी माहवारी किस तारीख को आई थी?";
    expect(texts(engine.apply(s, answer("lmp_date", date("2026-02-30"))))).toEqual([`तारीख़ समझ नहीं आई। ${q}`]);
    expect(texts(engine.apply(s, answer("lmp_date", date("1/9/2026"))))).toEqual([`तारीख़ समझ नहीं आई। ${q}`]);
    expect(texts(engine.apply(s, answer("lmp_date", date("2026-11-27"))))).toEqual([`यह तारीख़ आगे की है। ${q}`]);
    expect(texts(engine.apply(s, answer("lmp_date", date("2026-01-25"))))).toEqual([
      `यह तारीख़ दस महीने से ज़्यादा पुरानी है। ${q}`,
    ]);
    expect(texts(engine.apply(s, answer("lmp_date", date("2026-01-26"))))).toEqual(["आखिरी माहवारी 26 जनवरी 2026, सही है?"]);
    expect(texts(engine.apply(s, answer("lmp_date", date("2026-11-26"))))).toEqual(["आखिरी माहवारी 26 नवंबर 2026, सही है?"]);
  });
});

describe("multi_choice", () => {
  const atDanger = () =>
    run(fresh(), ...intro, ...pregnantRest.slice(0, 7)).state;

  it("drops none when it comes with other ids and dedupes", () => {
    const s = atDanger();
    expect(s.activeField).toBe("danger_signs");
    const t = engine.apply(s, answer("danger_signs", multi("none", "fever", "swelling", "fever")));
    expect(t.state.answers.danger_signs?.value).toEqual(multi("fever", "swelling"));
    expect(texts(t)[0]).toBe("ठीक है, तकलीफ़ तेज़ बुखार, हाथ, पैर या चेहरे पर सूजन।");
  });

  it("keeps none on its own and rejects unknown or empty selections", () => {
    const s = atDanger();
    expect(engine.apply(s, answer("danger_signs", multi("none"))).state.answers.danger_signs?.value).toEqual(multi("none"));
    expect(engine.apply(s, answer("danger_signs", multi("fever", "headache"))).state).toBe(s);
    expect(texts(engine.apply(s, answer("danger_signs", multi())))[0]).toMatch(/^कम से कम एक जवाब बताइए।/);
  });
});

describe("out of order and corrections", () => {
  it("accepts an answer for a later visible unanswered field and keeps asking the active one", () => {
    const s = run(fresh(), answer("full_name", text("सीता")), yesConfirm).state;
    const t = engine.apply(s, answer("village", text("रामपुर")));
    expect(t.state.answers.village?.value).toEqual(text("रामपुर"));
    expect(t.state.activeField).toBe("age");
    expect(texts(t)).toEqual(["ठीक है, गाँव रामपुर।", "आपकी उम्र कितनी है?"]);
    const next = run(t.state, answer("age", num(30)), answer("phone", phone("9123456780")), yesConfirm);
    expect(next.state.activeField).toBe("is_pregnant");
  });

  it("an answer for an answered field acts as a correction", () => {
    const s = run(fresh(), ...intro).state;
    const t = engine.apply(s, answer("age", num(25)));
    expect(t.state.answers.age?.value).toEqual(num(25));
    expect(texts(t)).toEqual(["ठीक है, उम्र अब 25 साल।", "क्या आप अभी गर्भवती हैं?"]);
  });

  it("a name correction is always confirmed before it replaces the value", () => {
    const s = run(fresh(), ...intro).state;
    const pending = engine.apply(s, correction("full_name", text("सीता कुमारी")));
    expect(pending.state.answers.full_name?.value).toEqual(text("सीता देवी"));
    expect(texts(pending)).toEqual(["नाम सीता कुमारी, सही है?"]);
    const t = engine.apply(pending.state, yesConfirm);
    expect(texts(t)).toEqual(["ठीक है, नाम अब सीता कुमारी।", "क्या आप अभी गर्भवती हैं?"]);
  });
});

describe("repeat and unclear", () => {
  it("repeat_request repeats the current question or the pending confirm", () => {
    const s = fresh();
    const r = engine.apply(s, { intent: "repeat_request", heard: "फिर से" });
    expect(r.state).toBe(s);
    expect(r.say).toEqual([{ text: "आपका पूरा नाम क्या है?", lang: "hi-IN", purpose: "question" }]);
    const p = engine.apply(s, answer("full_name", text("सीता"))).state;
    expect(texts(engine.apply(p, { intent: "repeat_request", heard: "" }))).toEqual(["नाम सीता, सही है?"]);
  });

  it("unclear reprompts more simply", () => {
    const s = fresh();
    const u = engine.apply(s, { intent: "unclear", heard: "हम्म", reason: "noise" });
    expect(u.state).toBe(s);
    expect(u.say).toEqual([{ text: "माफ़ कीजिए, समझ नहीं आया। अपना नाम बताइए।", lang: "hi-IN", purpose: "reprompt" }]);
    const p = engine.apply(s, answer("full_name", text("सीता"))).state;
    expect(texts(engine.apply(p, { intent: "unclear", heard: "", reason: "" }))).toEqual([
      "हाँ या नहीं बोलिए। नाम सीता, सही है?",
    ]);
  });
});

describe("summary and record", () => {
  it("summary reads back only visible captured values", () => {
    const s = run(fresh(), answer("full_name", text("सीता")), yesConfirm, answer("age", num(24))).state;
    expect(engine.summary(s)).toEqual({
      text: "आपकी जानकारी: नाम सीता, उम्र 24 साल।",
      lang: "hi-IN",
      purpose: "summary",
    });
    expect(engine.summary(fresh()).text).toBe("अभी तक कोई जानकारी नहीं मिली।");
  });

  it("toRecord excludes hidden fields and keeps a stable id across revisions", () => {
    const pregnant = run(fresh(), ...intro, ...pregnantRest).state;
    const flipped = engine.apply(pregnant, correction("is_pregnant", yes(false))).state;
    const done = run(flipped, answer("using_contraception", yes(false)), answer("wants_pregnancy_next_year", yes(true))).state;
    const first = engine.toRecord(pregnant, "2026-11-26T11:00:00Z");
    const second = engine.toRecord(done, "2026-11-26T12:00:00Z");
    expect(first.id).toBe("reg-s-1");
    expect(second.id).toBe(first.id);
    expect(second).toEqual({
      id: "reg-s-1",
      sessionId: "s-1",
      capturedAt: "2026-11-26T12:00:00Z",
      revision: 19,
      fields: {
        full_name: text("सीता देवी"),
        age: num(24),
        phone: phone("9876543210"),
        village: text("रामपुर"),
        is_pregnant: yes(false),
        using_contraception: yes(false),
        wants_pregnancy_next_year: yes(true),
      },
    });
    expect(Object.keys(first.fields)).toHaveLength(12);
    expect(engine.toRecord(engine.start("other", NOW).state, NOW).id).toBe("reg-other");
  });
});
