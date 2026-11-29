import { describe, expect, it } from "vitest";
import { firstPhone, formSummary, parseAnswer, readYesNo, shareLinks, type CustomForm, type FormQuestion } from "./index";

const q = (kind: FormQuestion["kind"], extra: Partial<FormQuestion> = {}): FormQuestion => ({ id: "q", hi: "?", en: "Question", kind, confirm: false, ...extra });
const now = new Date("2026-11-29T10:00:00+05:30");

describe("parseAnswer", () => {
  it("reads spoken and typed numbers within range", () => {
    expect(parseAnswer(q("number", { min: 1, max: 20 }), "परिवार में छह लोग हैं")).toEqual({ ok: true, value: 6, display: "6" });
    expect(parseAnswer(q("number", { min: 1, max: 20 }), "12")).toMatchObject({ ok: true, value: 12 });
    expect(parseAnswer(q("number", { min: 1, max: 20 }), "पचास")).toMatchObject({ ok: false });
  });
  it("reads hundreds, thousands and lakhs", () => {
    const amount = q("number", { min: 0, max: 10000000 });
    expect(parseAnswer(amount, "पांच सौ")).toMatchObject({ ok: true, value: 500 });
    expect(parseAnswer(amount, "दो हज़ार पांच सौ रुपये")).toMatchObject({ ok: true, value: 2500, display: "2,500" });
    expect(parseAnswer(amount, "डेढ़ लाख")).toMatchObject({ ok: true, value: 150000 });
    expect(parseAnswer(amount, "50 hazar")).toMatchObject({ ok: true, value: 50000 });
    expect(parseAnswer(amount, "8000")).toMatchObject({ ok: true, value: 8000, display: "8,000" });
  });
  it("reads a ten digit mobile number", () => {
    expect(parseAnswer(q("phone"), "9876543210")).toEqual({ ok: true, value: "9876543210", display: "98765 43210" });
    expect(parseAnswer(q("phone"), "12345")).toMatchObject({ ok: false });
  });
  it("reads yes and no in Hindi and Hinglish", () => {
    expect(parseAnswer(q("yes_no"), "हाँ है")).toMatchObject({ ok: true, value: true });
    expect(parseAnswer(q("yes_no"), "nahi")).toMatchObject({ ok: true, value: false });
    expect(parseAnswer(q("yes_no"), "पता नहीं")).toMatchObject({ ok: false });
  });
  it("reads typed dates and today", () => {
    expect(parseAnswer(q("date"), "05/11/2026", now)).toEqual({ ok: true, value: "2026-11-05", display: "2026-11-05" });
    expect(parseAnswer(q("date"), "2026-12-01", now)).toMatchObject({ ok: true, value: "2026-12-01" });
    expect(parseAnswer(q("date"), "आज", now)).toMatchObject({ ok: true, value: "2026-11-29" });
    expect(parseAnswer(q("date"), "31/02/2026", now)).toMatchObject({ ok: false });
  });
  it("picks a choice by name or by number", () => {
    const choice = q("choice", { options: ["गेहूं", "धान", "गन्ना"] });
    expect(parseAnswer(choice, "हम धान उगाते हैं")).toMatchObject({ ok: true, value: "धान" });
    expect(parseAnswer(choice, "तीन")).toMatchObject({ ok: true, value: "गन्ना" });
    expect(parseAnswer(choice, "मक्का")).toMatchObject({ ok: false });
  });
  it("keeps free text and trims the closing danda", () => {
    expect(parseAnswer(q("text"), " रमेश कुमार। ")).toEqual({ ok: true, value: "रमेश कुमार", display: "रमेश कुमार" });
    expect(parseAnswer(q("text"), "   ")).toMatchObject({ ok: false });
  });
});

describe("confirmation and sharing", () => {
  it("reads confirmation replies", () => {
    expect(readYesNo("हाँ सही है", true)).toBe(true);
    expect(readYesNo("गलत है", true)).toBe(false);
    expect(readYesNo("", true)).toBeNull();
  });
  const form: CustomForm = { id: "f", name: "Ration survey", description: "", questions: [q("text", { id: "name", en: "Head of family" }), q("phone", { id: "phone", en: "Mobile" })] };
  const answers = { name: { value: "Ramesh", display: "Ramesh" }, phone: { value: "9876543210", display: "98765 43210" } };
  it("builds a summary and finds the captured phone", () => {
    expect(formSummary(form, answers)).toBe("*Ration survey*\nHead of family: Ramesh\nMobile: 98765 43210\n\nSent from Apni Boli");
    expect(firstPhone(form, answers)).toBe("9876543210");
  });
  it("builds WhatsApp and SMS links with an Indian country code", () => {
    const links = shareLinks("Hi there", "9876543210");
    expect(links.whatsapp).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(links.sms).toBe("sms:+919876543210?&body=Hi%20there");
    expect(shareLinks("x", null).whatsapp).toBe("https://wa.me/?text=x");
  });
});
