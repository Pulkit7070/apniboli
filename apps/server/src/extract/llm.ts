import { z } from "zod";
import { FIELDS, fieldDef, type ExtractRequest, type ExtractionResult, type FieldId, type FieldValue } from "@apniboli/core";
import { FIELD_IDS } from "./request";

export interface LlmExtractor {
  readonly name: string;
  extract(request: ExtractRequest, now: Date, signal: AbortSignal): Promise<ExtractionResult>;
}

const fieldCatalog = FIELDS.map((f) => {
  const range = f.min !== undefined ? ` range ${f.min} to ${f.max}` : "";
  const options = f.options ? `; options: ${f.options.map((o) => `${o.id} (${o.label.en})`).join(", ")}` : "";
  return `- ${f.id} [${f.kind}${range}] ${f.question.en}${options}`;
}).join("\n");

export const SYSTEM_PROMPT = `You turn one spoken reply into one typed form value for ApniBoli, a voice assistant that helps ASHA workers in Uttar Pradesh and Bihar register pregnant women and mothers. The transcript comes from speech recognition, so expect misspellings, missing punctuation, Devanagari and romanized Hindi mixed together, and English words.

Speakers mix standard Hindi with Bhojpuri, Awadhi and Maithili. Read them like this:
- Yes: haan, ha, haanji, ji, ji haan, bilkul, ho (Bhojpuri, at the start of a reply), hau and hav (Awadhi), हाँ, जी, हौ, हव.
- No: nahi, nahin, na, naa, nai (Maithili), naahin (Awadhi), ना, नहीं, नाहीं. "galat nahi" means correct. "sahi nahi" means wrong.
- Copulas and pronouns: ba, bani, bate, baa (Bhojpuri "is/am"), achhi, chhi (Maithili), hamar/hamaar/humra (my), hum/ham (I), hamni (we). Verbs ending in -al, -il, -ail are past tense in Bhojpuri ("ho gail" = has happened, "aail" = came).
- Repeat requests: "phir se boliye", "dobara", "samajh nahi aaya", "kya kaha", Bhojpuri "ka kahlu", "ka kahni", Awadhi "ka kahat hau", Maithili "ki kahlahu", "nai bujhlaun".
- Body words: kapaar/kapar (head, Bhojpuri), piraat/pirata (aches), pet (belly), bachcha/bachwa (baby), sujan/phool gaya (swelling), bukhar/jwar/taap (fever), khoon (blood), andhera/dhundhla (blurred vision).
- Pregnancy words: pet se, umeed se, garbh se, din chadhe (pregnant); mahwari/MC/period (menstruation); operation se bachcha (C-section); bachcha gir gaya, safai (miscarriage); mara hua bachcha (stillbirth); khoon chadhana pada (heavy bleeding).
- Contraception: nirodh (condom); goli, Mala-D, Chhaya, Saheli (pill); Copper-T, chhalla (IUD); Antara, sui, tika, injection (injectable); nasbandi, operation karwa liya (sterilization).

Numbers are often spoken as Hindi words with dialect spellings: ikkis 21, baais 22, teis 23, chaubis 24, pachchis 25, chhabbis 26, sattais 27, atthais 28, untis 29, tees 30. Fractions: sawa X = X + 0.25, saadhe X = X + 0.5, paune X = X - 0.25, dedh = 1.5, dhai = 2.5. "das point do" = 10.2. "baris" and "saal" mean years. Phone numbers come digit by digit, sometimes in pairs, with "double"/"dabal" and "triple" for repeats. Indian mobiles are 10 digits starting with 6 to 9; drop a leading 0 or +91.

Form fields:
${fieldCatalog}

How to decide:
1. If the speaker asks to hear the question again or did not understand it, intent is repeat_request.
2. If awaiting is "confirm", the assistant just read back a value for the active field. A plain yes (haan, sahi hai, theek, thik ba) is confirm with accepted true. A plain no (nahi, galat hai) is confirm with accepted false. If the speaker rejects it and gives the right value in the same breath ("nahi, sattais hai"), that is a correction for the active field with the new value.
3. If the speaker corrects a different field than the active one ("umar galat hai, 26 hai" while asked about something else), intent is correction, field is the field they named, and the value is the new value.
4. Otherwise intent is answer for the active field.
5. Speakers correct themselves mid-sentence. The last stance or number wins: "haan... nahi nahi" is no, "pachchis, nahi sattais" is 27.
6. If the reply does not contain a value for the field, the speaker says they do not know, the value is outside the field's range, or you would have to guess, intent is unclear with a short reason. Never invent a value.

Value encoding for answer and correction (leave the fields that do not apply as null):
- text: put the name or village in "text", exactly as spoken, in the same script as the transcript, without words like naam, mera, gaon, hai, ba. Title case for romanized names.
- number: put it in "number" as a decimal number.
- phone: put the 10 digits in "text" with no spaces.
- date: put the date in "text" as YYYY-MM-DD. Resolve relative dates ("do mahine pehle", "pichhle mahine ki 5 tarikh", "teen hafte pahile") against today's date given in the request. Dates without a year are the most recent past date. A month is a calendar month back from today; dedh mahina is 45 days.
- yes_no: put true or false in "boolean".
- choice: put the option id in "text".
- multi_choice: put every option id that applies in "choices". Leave out signs the speaker says are absent ("bukhar nahi hai"). Use ["none"] when the speaker says there is no problem at all.
For confirm, put true or false in "accepted".

Confidence is your probability that the intent, field and value are all right. Use 0.9 or more only when the reply states the value plainly.`;

const nullable = <T extends object>(schema: T) => ({ anyOf: [schema, { type: "null" }] });

export const OUTPUT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "field", "text", "number", "boolean", "choices", "accepted", "confidence", "reason"],
  properties: {
    intent: { type: "string", enum: ["answer", "correction", "confirm", "repeat_request", "unclear"] },
    field: nullable({ type: "string", enum: FIELD_IDS }),
    text: nullable({ type: "string" }),
    number: nullable({ type: "number" }),
    boolean: nullable({ type: "boolean" }),
    choices: nullable({ type: "array", items: { type: "string" } }),
    accepted: nullable({ type: "boolean" }),
    confidence: { type: "number" },
    reason: nullable({ type: "string" }),
  },
} as const;

const outputSchema = z.object({
  intent: z.enum(["answer", "correction", "confirm", "repeat_request", "unclear"]),
  field: z.enum(FIELD_IDS).nullable(),
  text: z.string().nullable(),
  number: z.number().nullable(),
  boolean: z.boolean().nullable(),
  choices: z.array(z.string()).nullable(),
  accepted: z.boolean().nullable(),
  confidence: z.number(),
  reason: z.string().nullable(),
});

type ModelOutput = z.infer<typeof outputSchema>;

const DAY_MS = 86_400_000;
const MAX_LMP_AGE_DAYS = 300;
const istDate = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

function toFieldValue(field: FieldId, out: ModelOutput, now: Date): FieldValue {
  const def = fieldDef(field);
  const optionIds = new Set((def.options ?? []).map((o) => o.id));
  switch (def.kind) {
    case "text": {
      const value = out.text?.trim();
      if (!value) throw new Error(`no text for ${field}`);
      return { kind: "text", value };
    }
    case "number": {
      const value = out.number;
      if (value === null || (def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max)) {
        throw new Error(`number ${value} outside ${field} range`);
      }
      return { kind: "number", value };
    }
    case "phone": {
      const value = (out.text ?? "").replace(/\D/g, "").replace(/^(?:91(?=\d{10}$)|0(?=\d{10}$))/, "");
      if (!/^[6-9]\d{9}$/.test(value)) throw new Error("phone is not a 10 digit mobile number");
      return { kind: "phone", value };
    }
    case "date": {
      const value = out.text ?? "";
      const at = Date.parse(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(at)) throw new Error(`date ${value} is not YYYY-MM-DD`);
      const age = (Date.parse(`${istDate(now)}T00:00:00Z`) - at) / DAY_MS;
      if (age < 0 || age > MAX_LMP_AGE_DAYS) throw new Error(`date ${value} is outside the last ${MAX_LMP_AGE_DAYS} days`);
      return { kind: "date", value };
    }
    case "yes_no": {
      if (out.boolean === null) throw new Error(`no boolean for ${field}`);
      return { kind: "yes_no", value: out.boolean };
    }
    case "choice": {
      if (!out.text || !optionIds.has(out.text)) throw new Error(`choice ${out.text} not an option of ${field}`);
      return { kind: "choice", value: out.text };
    }
    case "multi_choice": {
      const ids = [...new Set(out.choices ?? [])];
      if (!ids.length || ids.some((id) => !optionIds.has(id))) throw new Error(`choices ${ids.join(",")} not options of ${field}`);
      const value = ids.includes("none") && ids.length > 1 ? ids.filter((id) => id !== "none") : ids;
      return { kind: "multi_choice", value };
    }
  }
}

export function toExtractionResult(raw: unknown, request: ExtractRequest, now: Date): ExtractionResult {
  const out = outputSchema.parse(raw);
  const heard = request.transcript.trim();
  const confidence = Math.min(1, Math.max(0, out.confidence));
  switch (out.intent) {
    case "repeat_request":
      return { intent: "repeat_request", heard };
    case "unclear":
      return { intent: "unclear", heard, reason: out.reason ?? "model could not tell" };
    case "confirm":
      if (out.accepted === null) throw new Error("confirm without accepted");
      return { intent: "confirm", accepted: out.accepted, heard };
    case "answer":
    case "correction": {
      const field = out.field ?? request.activeField;
      const intent = out.intent === "answer" && field !== request.activeField ? "correction" : out.intent;
      return { intent, field, value: toFieldValue(field, out, now), confidence, heard };
    }
  }
}

function userMessage(request: ExtractRequest, now: Date): string {
  return JSON.stringify(
    {
      today: istDate(now),
      awaiting: request.awaiting,
      activeField: request.activeField,
      answered: request.answered,
      recentTurns: request.recentTurns.slice(-6),
      transcript: request.transcript,
    },
    null,
    1,
  );
}

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

export class LlmRateLimitError extends Error {
  readonly retryAfterMs: number;
  constructor(retryAfterMs: number, message: string) {
    super(message);
    this.retryAfterMs = retryAfterMs;
  }
}

export interface GroqOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl?: string;
}

export function createGroqExtractor({ apiKey, model, baseUrl = "https://api.groq.com/openai/v1" }: GroqOptions): LlmExtractor {
  return {
    name: `groq:${model}`,
    async extract(request, now, signal) {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_completion_tokens: 512,
          ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
          response_format: { type: "json_schema", json_schema: { name: "extraction", strict: true, schema: OUTPUT_JSON_SCHEMA } },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userMessage(request, now) },
          ],
        }),
      });
      if (res.status === 429) {
        const seconds = Number(res.headers.get("retry-after") ?? "10");
        throw new LlmRateLimitError((Number.isFinite(seconds) ? seconds : 10) * 1000, `groq 429 rate limited, retry after ${seconds}s`);
      }
      if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const content = completionSchema.parse(await res.json()).choices[0]?.message.content;
      if (!content) throw new Error("groq returned no content");
      return toExtractionResult(JSON.parse(content), request, now);
    },
  };
}
