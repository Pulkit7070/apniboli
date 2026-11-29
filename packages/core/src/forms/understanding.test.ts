import { describe, expect, it } from "vitest";
import { findCorrection, parseAnswer, prefillFromProfile, readYesNo, type FormQuestion } from "./index";

const q = (id: string, en: string, kind: FormQuestion["kind"], extra: Partial<FormQuestion> = {}): FormQuestion => ({ id, hi: en, en, kind, confirm: false, ...extra });

describe("merged yes words", () => {
  it("treats common recognizer merges of haan ji as yes", () => {
    expect(parseAnswer(q("b", "Bank account", "yes_no"), "हाजी है")).toMatchObject({ ok: true, value: true });
    expect(parseAnswer(q("b", "Bank account", "yes_no"), "हाथ")).toMatchObject({ ok: true, value: true });
    expect(readYesNo("हांजी", true)).toBe(true);
  });
  it("does not read longer sentences with those words as yes", () => {
    expect(parseAnswer(q("b", "Bank account", "yes_no"), "हाथ में चोट लगी है")).toMatchObject({ ok: false });
  });
});

describe("Hindi words for English options", () => {
  const occupation = q("o", "Occupation", "choice", { options: ["Farmer", "Shopkeeper", "Labourer"] });
  it("matches Hindi speech to English option labels", () => {
    expect(parseAnswer(occupation, "मैं किसान हूँ")).toMatchObject({ ok: true, value: "Farmer" });
    expect(parseAnswer(occupation, "दुकानदार")).toMatchObject({ ok: true, value: "Shopkeeper" });
    expect(parseAnswer(occupation, "मजदूरी करता हूँ")).toMatchObject({ ok: true, value: "Labourer" });
  });
  it("matches English speech to Hindi option labels", () => {
    expect(parseAnswer(q("c", "Crop", "choice", { options: ["गेहूं", "धान", "गन्ना"] }), "wheat")).toMatchObject({ ok: true, value: "गेहूं" });
  });
  it("still refuses an option that is not offered", () => {
    expect(parseAnswer(occupation, "मैं छात्र हूँ")).toMatchObject({ ok: false });
  });
});

describe("correcting an earlier answer by voice", () => {
  const questions = [q("name", "Full name", "text"), q("village", "Village", "text"), q("age", "Age", "number", { min: 0, max: 120 }), q("land", "Land owned (bigha)", "number", { min: 0, max: 500 })];
  const answered = { name: 1, village: 1, age: 1 };
  it("changes the village when the worker says so", () => {
    expect(findCorrection(questions, answered, "नहीं, गाँव सीतापुर है", "land")).toEqual({ questionId: "village", value: "सीतापुर", display: "सीतापुर" });
  });
  it("works on what the recognizer actually returns", () => {
    expect(findCorrection(questions, answered, "नहीं मेरा गाँव सीतापुर है", "land")).toMatchObject({ value: "सीतापुर" });
    expect(findCorrection(questions, answered, "गलत गांव का नाम सीतापुर है", "land")).toMatchObject({ value: "सीतापुर" });
    expect(findCorrection(questions, answered, "नहीं नहीं गांड सीतापुर लिखो", "land")).toMatchObject({ value: "सीतापुर" });
    expect(findCorrection(questions, answered, "नहीं विलेज सीतापुर है", "land")).toMatchObject({ value: "सीतापुर" });
  });
  it("changes a number", () => {
    expect(findCorrection(questions, answered, "गलत, उम्र पैंतालीस है", "land")).toMatchObject({ questionId: "age", value: 45 });
  });
  it("ignores a normal answer to the current question", () => {
    expect(findCorrection(questions, answered, "पाँच बीघा", "land")).toBeNull();
    expect(findCorrection(questions, answered, "नहीं", "land")).toBeNull();
  });
  it("only corrects questions that were already answered", () => {
    expect(findCorrection(questions, { name: 1 }, "गाँव सीतापुर है", "age")).toBeNull();
  });
});

describe("saved details fill options in either language", () => {
  it("fills a Hindi gender option from a saved English value", () => {
    const gender = q("g", "लिंग", "choice", { options: ["पुरुष", "महिला"] });
    expect(prefillFromProfile([gender], { gender: { value: "Male", display: "Male" } })).toEqual({ g: { value: "पुरुष", display: "पुरुष" } });
  });
});

describe("phone digits", () => {
  it("collects spoken digits for the two-part fallback", async () => {
    const { spokenDigits, speechHints } = await import("./index");
    expect(spokenDigits("नौ आठ सात छह पाँच")).toBe("98765");
    expect(spokenDigits("डबल नौ आठ")).toBe("998");
    expect(speechHints({ id: "p", hi: "", en: "Mobile", kind: "phone", confirm: true }, false)?.words).toContain("शून्य");
    expect(speechHints({ id: "p", hi: "", en: "Mobile", kind: "phone", confirm: true }, true)).toBeUndefined();
  });
});
