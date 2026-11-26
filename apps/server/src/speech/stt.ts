import type { SttResult } from "@apniboli/core";

export interface SttProvider {
  readonly name: string;
  transcribe(wav: Uint8Array, signal: AbortSignal): Promise<SttResult>;
}

export interface SttConfig {
  readonly sarvamKey: string | null;
  readonly groqKey: string | null;
  readonly deepgramKey: string | null;
  readonly whisperUrl: string | null;
}

export interface SttFailure {
  readonly provider: string;
  readonly reason: string;
}

export type SttOutcome =
  | { readonly ok: true; readonly result: SttResult; readonly failures: readonly SttFailure[] }
  | { readonly ok: false; readonly failures: readonly SttFailure[] };

const WHISPER_PROMPT = "आशा दीदी गर्भवती महिला का पंजीकरण कर रही हैं। हाँ। नहीं। जी। जी हाँ। मोबाइल नंबर बताइए।";

const LANGUAGE_NAMES: Record<string, string> = { hindi: "hi-IN", english: "en-IN" };

function wavBlob(wav: Uint8Array): Blob {
  return new Blob([wav.slice()], { type: "audio/wav" });
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status} ${body.slice(0, 200)}`.trim());
  }
  return response.json();
}

interface WhisperJson {
  readonly text?: string;
  readonly language?: string;
  readonly segments?: readonly { readonly avg_logprob?: number }[];
}

function fromWhisper(json: WhisperJson, provider: string): SttResult {
  const logprobs = (json.segments ?? [])
    .map((segment) => segment.avg_logprob)
    .filter((value): value is number => typeof value === "number");
  const confidence =
    logprobs.length === 0
      ? null
      : Math.round(Math.min(1, Math.exp(logprobs.reduce((a, b) => a + b, 0) / logprobs.length)) * 1000) / 1000;
  const language = json.language ? (LANGUAGE_NAMES[json.language.toLowerCase()] ?? json.language) : null;
  return { text: (json.text ?? "").trim(), language, confidence, provider };
}

function whisperForm(wav: Uint8Array, model: string | null): FormData {
  const form = new FormData();
  form.append("file", wavBlob(wav), "audio.wav");
  if (model !== null) form.append("model", model);
  form.append("language", "hi");
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  form.append("prompt", WHISPER_PROMPT);
  return form;
}

export function sarvamStt(key: string): SttProvider {
  return {
    name: "sarvam",
    async transcribe(wav, signal) {
      const form = new FormData();
      form.append("file", wavBlob(wav), "audio.wav");
      form.append("model", "saaras:v4");
      form.append("mode", "transcribe");
      form.append("language_code", "hi-IN");
      const json = (await readJson(
        await fetch("https://api.sarvam.ai/speech-to-text", {
          method: "POST",
          headers: { "api-subscription-key": key },
          body: form,
          signal,
        }),
      )) as { transcript?: string; language_code?: string | null };
      return {
        text: (json.transcript ?? "").trim(),
        language: json.language_code ?? null,
        confidence: null,
        provider: "sarvam",
      };
    },
  };
}

export function groqStt(key: string): SttProvider {
  return {
    name: "groq",
    async transcribe(wav, signal) {
      const json = await readJson(
        await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}` },
          body: whisperForm(wav, "whisper-large-v3-turbo"),
          signal,
        }),
      );
      return fromWhisper(json as WhisperJson, "groq");
    },
  };
}

export function deepgramStt(key: string): SttProvider {
  return {
    name: "deepgram",
    async transcribe(wav, signal) {
      const params = new URLSearchParams({ model: "nova-3", language: "multi", smart_format: "true" });
      params.append("language_hint", "hi");
      params.append("language_hint", "en");
      const json = (await readJson(
        await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
          method: "POST",
          headers: { authorization: `Token ${key}`, "content-type": "audio/wav" },
          body: wav.slice(),
          signal,
        }),
      )) as {
        results?: {
          channels?: readonly {
            detected_language?: string;
            alternatives?: readonly { transcript?: string; confidence?: number; languages?: readonly string[] }[];
          }[];
        };
      };
      const channel = json.results?.channels?.[0];
      const best = channel?.alternatives?.[0];
      return {
        text: (best?.transcript ?? "").trim(),
        language: best?.languages?.[0] ?? channel?.detected_language ?? null,
        confidence: best?.confidence ?? null,
        provider: "deepgram",
      };
    },
  };
}

export function whisperCppStt(url: string): SttProvider {
  return {
    name: "whisper-local",
    async transcribe(wav, signal) {
      const json = await readJson(await fetch(url, { method: "POST", body: whisperForm(wav, null), signal }));
      return fromWhisper(json as WhisperJson, "whisper-local");
    },
  };
}

export function sttProviders(config: SttConfig): SttProvider[] {
  const providers: SttProvider[] = [];
  if (config.sarvamKey) providers.push(sarvamStt(config.sarvamKey));
  if (config.groqKey) providers.push(groqStt(config.groqKey));
  if (config.deepgramKey) providers.push(deepgramStt(config.deepgramKey));
  if (config.whisperUrl) providers.push(whisperCppStt(config.whisperUrl));
  return providers;
}

export async function transcribeWithFallback(
  providers: readonly SttProvider[],
  wav: Uint8Array,
  timeoutMs: number,
): Promise<SttOutcome> {
  const failures: SttFailure[] = [];
  for (const provider of providers) {
    try {
      const result = await provider.transcribe(wav, AbortSignal.timeout(timeoutMs));
      return { ok: true, result, failures };
    } catch (error) {
      const reason =
        error instanceof DOMException && error.name === "TimeoutError"
          ? `timed out after ${timeoutMs} ms`
          : error instanceof Error
            ? error.message
            : String(error);
      failures.push({ provider: provider.name, reason });
    }
  }
  return { ok: false, failures };
}
