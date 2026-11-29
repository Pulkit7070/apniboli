import type { AnswerValue, CustomForm, FormQuestion, QuestionKind } from "./index";

const FORM_LINK = /^https:\/\/docs\.google\.com\/forms\/d\/e\/([A-Za-z0-9_-]{20,})\/(?:viewform|formResponse)(?:[?#].*)?$/;

export function googleFormId(url: string): string | null {
  return url.trim().match(FORM_LINK)?.[1] ?? null;
}

export function isGoogleFormLink(url: string): boolean {
  return /^https:\/\/(forms\.gle\/[A-Za-z0-9_-]+\/?$|docs\.google\.com\/forms\/)/.test(url.trim());
}

export function extractLoadData(html: string): unknown[] | null {
  const start = html.indexOf("FB_PUBLIC_LOAD_DATA_");
  if (start < 0) return null;
  const open = html.indexOf("[", start);
  const end = html.indexOf(";</script>", open);
  if (open < 0 || end < 0) return null;
  try {
    const data = JSON.parse(html.slice(open, end));
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

const NUMBER_HINT = /\bage\b|how many|number of|income|amount|rupees|\brs\b|bigha|acre|hectare|kitn|उम्र|कितन|आय|रुपये|बीघा/i;
const PHONE_HINT = /mobile|phone|whats\s*app|फ़?फोन|मोबाइल/i;
const YES_NO = /^(yes|haan|हाँ|हां)$/i;
const NO = /^(no|nahi|नहीं)$/i;

function kindFor(type: number, title: string, options: string[]): QuestionKind | null {
  if (type === 2 || type === 3) {
    if (options.length === 2 && options.some((o) => YES_NO.test(o.trim())) && options.some((o) => NO.test(o.trim()))) return "yes_no";
    return "choice";
  }
  if (type === 9) return "date";
  if (type === 0 || type === 1) {
    if (PHONE_HINT.test(title)) return "phone";
    if (NUMBER_HINT.test(title)) return "number";
    return "text";
  }
  return null;
}

export interface ImportedForm {
  readonly form: CustomForm;
  readonly skipped: readonly string[];
}

export function parseGoogleForm(data: readonly unknown[], viewUrl: string): ImportedForm {
  const id = googleFormId(viewUrl);
  if (!id) throw new Error("not a Google Form view link");
  const body = data[1] as unknown[] | undefined;
  const items = (body?.[1] as unknown[] | undefined) ?? [];
  const title = (typeof body?.[8] === "string" && body[8]) || (typeof data[3] === "string" && data[3]) || "Google Form";
  const description = typeof body?.[0] === "string" ? body[0] : "";
  const questions: FormQuestion[] = [];
  const skipped: string[] = [];
  for (const raw of items) {
    if (!Array.isArray(raw)) continue;
    const itemTitle = typeof raw[1] === "string" ? raw[1].trim() : "";
    const type = typeof raw[3] === "number" ? raw[3] : -1;
    const fields = Array.isArray(raw[4]) ? raw[4] : [];
    const field = fields[0];
    if (!Array.isArray(field) || fields.length !== 1) {
      if (itemTitle && type !== 6 && type !== 8 && type !== 11 && type !== 12) skipped.push(itemTitle);
      continue;
    }
    const entryId = String(field[0]);
    const options = Array.isArray(field[1]) ? field[1].map((o: unknown) => (Array.isArray(o) ? String(o[0] ?? "") : "")).filter(Boolean) : [];
    const kind = kindFor(type, itemTitle, options);
    if (!kind || !itemTitle) {
      skipped.push(itemTitle || `Question ${questions.length + 1}`);
      continue;
    }
    const question: FormQuestion = {
      id: `g-${entryId}`,
      hi: itemTitle,
      en: itemTitle,
      kind,
      confirm: kind === "phone" || kind === "number" || kind === "date",
      entryId,
      ...(kind === "choice" ? { options } : {}),
      ...(kind === "yes_no" ? { options } : {}),
    };
    questions.push(question);
  }
  return {
    form: { id: `gform-${id}`, name: title, description: description || "Imported from Google Forms.", questions, googleFormUrl: `https://docs.google.com/forms/d/e/${id}/viewform` },
    skipped,
  };
}

function gValue(question: FormQuestion, value: AnswerValue): string {
  if (question.kind === "yes_no") {
    const options = question.options ?? [];
    const yes = options.find((o) => YES_NO.test(o.trim())) ?? "Yes";
    const no = options.find((o) => NO.test(o.trim())) ?? "No";
    return value === true ? yes : no;
  }
  return String(value);
}

export function googlePrefillUrl(form: CustomForm, answers: Readonly<Record<string, { value: AnswerValue }>>): string | null {
  if (!form.googleFormUrl) return null;
  const params = ["usp=pp_url"];
  for (const q of form.questions) {
    const answer = answers[q.id];
    if (q.entryId && answer) params.push(`entry.${q.entryId}=${encodeURIComponent(gValue(q, answer.value))}`);
  }
  return `${form.googleFormUrl}?${params.join("&")}`;
}

const PREFILL = /^https:\/\/docs\.google\.com\/forms\/d\/e\/([A-Za-z0-9_-]{20,})\/viewform\?(.*)$/;

export function formResponseRequest(prefillUrl: string): { readonly action: string; readonly body: string } | null {
  const match = prefillUrl.match(PREFILL);
  if (!match) return null;
  const pairs = (match[2] ?? "").split("&").filter((pair) => /^entry\.\d+=/.test(pair));
  if (!pairs.length) return null;
  return { action: `https://docs.google.com/forms/d/e/${match[1]}/formResponse`, body: pairs.join("&") };
}
