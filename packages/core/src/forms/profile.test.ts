import { describe, expect, it } from "vitest";
import { formResponseRequest, googlePrefillUrl, isGoogleFormLink, parseGoogleForm, prefillFromProfile, profileFromAnswers, profileKeyFor, type FormQuestion } from "./index";

const q = (en: string, kind: FormQuestion["kind"], extra: Partial<FormQuestion> = {}): FormQuestion => ({ id: en, hi: en, en, kind, confirm: false, ...extra });

describe("profile matching", () => {
  it("maps common form labels in English and Hindi", () => {
    expect(profileKeyFor(q("Full Name", "text"))).toBe("name");
    expect(profileKeyFor(q("आपका नाम", "text"))).toBe("name");
    expect(profileKeyFor(q("Village name", "text"))).toBe("village");
    expect(profileKeyFor(q("ज़िला", "text"))).toBe("district");
    expect(profileKeyFor(q("Contact", "phone"))).toBe("phone");
    expect(profileKeyFor(q("Do you have a bank account?", "yes_no"))).toBe("bank_account");
    expect(profileKeyFor(q("Father's name", "text"))).toBeNull();
    expect(profileKeyFor(q("Favourite crop", "text"))).toBeNull();
  });
  it("prefills only values that fit the question", () => {
    const questions = [q("Name", "text"), q("Age", "number", { min: 18, max: 60 }), q("Occupation", "choice", { options: ["Farmer", "Shopkeeper"] }), q("Remarks", "text")];
    const filled = prefillFromProfile(questions, {
      name: { value: "Ramesh Kumar", display: "Ramesh Kumar" },
      age: { value: 72, display: "72" },
      occupation: { value: "Farmer", display: "Farmer" },
    });
    expect(Object.keys(filled)).toEqual(["Name", "Occupation"]);
  });
  it("builds a profile from answers", () => {
    const questions = [q("Mobile number", "phone"), q("Remarks", "text")];
    expect(profileFromAnswers(questions, { "Mobile number": { value: "9876543210", display: "98765 43210" }, Remarks: { value: "x", display: "x" } }))
      .toEqual({ phone: { value: "9876543210", display: "98765 43210" } });
  });
});

describe("Google Form import", () => {
  const url = "https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormIdentifier000/viewform";
  const data = [null, [
    "Survey for the block office",
    [
      [111, "Full name", null, 0, [[1001, null, 1]]],
      [112, "Mobile number", null, 0, [[1002, null, 1]]],
      [113, "Age", null, 0, [[1003, null, 0]]],
      [114, "Occupation", null, 2, [[1004, [["Farmer"], ["Shopkeeper"], ["Labourer"]], 1]]],
      [115, "Do you have a bank account?", null, 2, [[1005, [["Yes"], ["No"]], 1]]],
      [116, "Visit date", null, 9, [[1006, null, 0]]],
      [117, "Section", null, 8, null],
      [118, "Rate us", null, 7, [[1007, null, 0], [1008, null, 0]]],
    ],
    null, null, null, null, null, null, "Block survey",
  ], "/forms", "Block survey"];
  it("recognises Google Form links", () => {
    expect(isGoogleFormLink("https://forms.gle/abc123")).toBe(true);
    expect(isGoogleFormLink(url)).toBe(true);
    expect(isGoogleFormLink("https://evil.example/forms/d/e/x")).toBe(false);
  });
  it("turns form items into typed questions and skips unsupported ones", () => {
    const { form, skipped } = parseGoogleForm(data, url);
    expect(form.name).toBe("Block survey");
    expect(form.questions.map((x) => [x.en, x.kind, x.entryId])).toEqual([
      ["Full name", "text", "1001"], ["Mobile number", "phone", "1002"], ["Age", "number", "1003"],
      ["Occupation", "choice", "1004"], ["Do you have a bank account?", "yes_no", "1005"], ["Visit date", "date", "1006"],
    ]);
    expect(skipped).toEqual(["Rate us"]);
  });
  it("builds a pre-filled link with the form's own option labels", () => {
    const { form } = parseGoogleForm(data, url);
    const link = googlePrefillUrl(form, { "g-1001": { value: "रमेश कुमार" }, "g-1005": { value: true }, "g-1003": { value: 34 } });
    const params = Object.fromEntries(link!.split("?")[1]!.split("&").map((pair) => pair.split("=").map(decodeURIComponent)));
    expect(link!.startsWith("https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormIdentifier000/viewform?")).toBe(true);
    expect(params).toEqual({ usp: "pp_url", "entry.1001": "रमेश कुमार", "entry.1003": "34", "entry.1005": "Yes" });
  });
});

describe("submitting a pre-filled Google Form", () => {
  it("turns a pre-filled link into a formResponse post", () => {
    expect(formResponseRequest("https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormIdentifier000/viewform?usp=pp_url&entry.1001=%E0%A4%B0&entry.1005=Yes")).toEqual({
      action: "https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormIdentifier000/formResponse",
      body: "entry.1001=%E0%A4%B0&entry.1005=Yes",
    });
  });
  it("refuses anything that is not a pre-filled Google Form link", () => {
    expect(formResponseRequest("https://example.com/forms/d/e/x/viewform?entry.1=a")).toBeNull();
    expect(formResponseRequest("https://docs.google.com/forms/d/e/1FAIpQLSdExampleFormIdentifier000/viewform?usp=pp_url")).toBeNull();
  });
});
