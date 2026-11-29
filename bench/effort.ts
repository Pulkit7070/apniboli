import { writeFileSync } from "node:fs";

const form = [
  { q: "Full name", kind: "text", answer: "रमेश कुमार" },
  { q: "Mobile number", kind: "phone", answer: "9876543210" },
  { q: "Village", kind: "text", answer: "रामपुर" },
  { q: "District", kind: "text", answer: "बाराबंकी" },
  { q: "Age", kind: "number", answer: "42" },
  { q: "Occupation", kind: "choice", answer: "Farmer" },
  { q: "Land owned (bigha)", kind: "number", answer: "5" },
  { q: "Do you have a bank account?", kind: "choice", answer: "Yes" },
  { q: "Main crop", kind: "choice", answer: "धान" },
] as const;

const chars = (s: string) => [...s].length;
const typed = form.filter((f) => f.kind !== "choice");
const choices = form.filter((f) => f.kind === "choice");

const manual = {
  taps: typed.length + choices.length + 1,
  typedCharacters: typed.reduce((n, f) => n + chars(f.answer), 0),
};
const dictation = {
  taps: typed.length * 2 + choices.length + 1,
  typedCharacters: typed.filter((f) => f.kind !== "text").reduce((n, f) => n + chars(f.answer), 0),
  note: "Focus + mic tap per text field; numbers and phone retyped because dictation-style output was 0% form-ready for them in the accuracy test; radios tapped by hand.",
};
const apniBoli = {
  taps: 7,
  typedCharacters: 0,
  spokenAnswers: form.length,
  spokenConfirmations: 3,
  note: "Measured in the recorded flow: tap link box, paste, Import, Fill by voice, Someone new, Open pre-filled Google Form, Submit.",
};
const secondForm = { questions: 11, askedManual: 11, askedDictation: 11, askedApniBoli: 8, note: "Kisan loan intake for the same person; Apni Boli filled name, mobile and village from saved details (measured: \"3 filled from saved details\")." };
const report = { form: "Kisan Samman Yojana - Registration (9 questions)", manual, dictation, apniBoli, secondForm };
writeFileSync(new URL("./effort.json", import.meta.url), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
