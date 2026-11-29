import { readFileSync, writeFileSync } from "node:fs";
import { parseAnswer, type FormQuestion } from "../packages/core/src/index";

type Item = { id: string; kind: FormQuestion["kind"]; q: string; say: string; expect: string | number; min?: number; max?: number; options?: string[] };
type Transcript = { clip: string; text: string; ms: number; offline: boolean };

const dir = new URL(".", import.meta.url).pathname;
const items: Item[] = JSON.parse(readFileSync(`${dir}dataset.json`, "utf8"));
const transcripts: Transcript[] = JSON.parse(readFileSync(`${dir}transcripts.json`, "utf8"));
const today = new Date();
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const norm = (s: string) => s.normalize("NFD").replace(/़/g, "").replace(/ँ/g, "ं").normalize("NFC").replace(/[।.,?!]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
const digits = (s: string) => s.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/\D/g, "");

function want(item: Item) {
  return item.expect === "TODAY" ? iso(today) : item.expect;
}

function dictationValue(item: Item, text: string): boolean {
  const target = want(item);
  switch (item.kind) {
    case "phone": return digits(text) === target;
    case "number": return digits(text) !== "" && Number(digits(text)) === target;
    case "text": return norm(text) === norm(String(target));
    case "choice":
    case "yes_no": return (item.options ?? []).some((o) => norm(o) === norm(text)) && norm(text) === norm(String(target));
    case "date": return text.trim() === target;
  }
}

function apniBoliOutcome(item: Item, text: string): "correct" | "rejected" | "read-back" | "silent" {
  if (apniBoliValue(item, text)) return "correct";
  const question: FormQuestion = { id: item.id, hi: item.q, en: item.q, kind: item.kind, confirm: false, min: item.min, max: item.max, options: item.options };
  if (!parseAnswer(question, text).ok) return "rejected";
  return item.kind === "phone" || item.kind === "number" || item.kind === "date" ? "read-back" : "silent";
}

function dictationOutcome(item: Item, text: string): "correct" | "silent" {
  return dictationValue(item, text) ? "correct" : "silent";
}

function apniBoliValue(item: Item, text: string): boolean {
  const question: FormQuestion = { id: item.id, hi: item.q, en: item.q, kind: item.kind, confirm: false, min: item.min, max: item.max, options: item.options };
  const parsed = parseAnswer(question, text);
  if (!parsed.ok) return false;
  const target = want(item);
  if (item.kind === "yes_no") return (parsed.value ? "Yes" : "No") === target;
  return parsed.value === target || (typeof target === "string" && norm(String(parsed.value)) === norm(target));
}

const rows = transcripts.map((t) => {
  const [id, variant] = t.clip.replace(".wav", "").split(/-(?=[^-]+$)/) as [string, string];
  const item = items.find((i) => i.id === id)!;
  return { id, variant, kind: item.kind, said: item.say, heard: t.text, sttExact: norm(t.text) === norm(item.say), dictation: dictationValue(item, t.text), apniBoli: apniBoliValue(item, t.text), apniBoliOutcome: apniBoliOutcome(item, t.text), dictationOutcome: dictationOutcome(item, t.text), ms: t.ms, offline: t.offline };
});

const pct = (n: number, d: number) => Math.round((n / d) * 1000) / 10;
const summarize = (subset: typeof rows) => ({
  clips: subset.length,
  sttExact: pct(subset.filter((r) => r.sttExact).length, subset.length),
  dictation: pct(subset.filter((r) => r.dictation).length, subset.length),
  apniBoli: pct(subset.filter((r) => r.apniBoli).length, subset.length),
  apniBoliRejected: subset.filter((r) => r.apniBoliOutcome === "rejected").length,
  apniBoliReadBack: subset.filter((r) => r.apniBoliOutcome === "read-back").length,
  apniBoliSilentWrong: subset.filter((r) => r.apniBoliOutcome === "silent").length,
  dictationNeedsFix: subset.filter((r) => r.dictationOutcome === "silent").length,
});
const kinds = [...new Set(rows.map((r) => r.kind))];
const variants = [...new Set(rows.map((r) => r.variant))];
const report = {
  overall: summarize(rows),
  byKind: Object.fromEntries(kinds.map((k) => [k, summarize(rows.filter((r) => r.kind === k))])),
  byVariant: Object.fromEntries(variants.map((v) => [v, summarize(rows.filter((r) => r.variant === v))])),
  offline: summarize(rows.filter((r) => r.offline)),
  medianMs: rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)],
  apniBoliMisses: rows.filter((r) => !r.apniBoli).map((r) => ({ id: r.id, variant: r.variant, said: r.said, heard: r.heard })),
  rows,
};
writeFileSync(`${dir}results.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ overall: report.overall, byKind: report.byKind, byVariant: report.byVariant, offline: report.offline, medianMs: report.medianMs }, null, 1));
console.log("Apni Boli misses:", JSON.stringify(report.apniBoliMisses, null, 0));
