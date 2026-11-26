import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { SttResult, TtsRequest } from "@apniboli/core";
import { env } from "../env";
import { sttProviders, transcribeWithFallback, type SttProvider } from "./stt";
import { ttsProvider, type TtsProvider } from "./tts";
import { wavProblem } from "./wav";

export interface SpeechDeps {
  readonly stt: readonly SttProvider[];
  readonly tts: TtsProvider | null;
  readonly sttTimeoutMs: number;
  readonly ttsTimeoutMs: number;
}

const MAX_WAV_BYTES = 30 * 16000 * 2 + 4096;

const ttsSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  lang: z.enum(["hi-IN", "en-IN"]),
}) satisfies z.ZodType<TtsRequest>;

export function createSpeechRoute(deps: SpeechDeps): Hono {
  const route = new Hono();

  route.post(
    "/stt",
    bodyLimit({
      maxSize: MAX_WAV_BYTES,
      onError: (c) => c.json({ error: "audio_too_large", maxBytes: MAX_WAV_BYTES }, 413),
    }),
    async (c) => {
      if (deps.stt.length === 0) return c.json({ error: "no_stt_provider" }, 503);
      const wav = new Uint8Array(await c.req.arrayBuffer());
      const problem = wavProblem(wav);
      if (problem !== null) return c.json({ error: "invalid_audio", detail: problem }, 400);
      const outcome = await transcribeWithFallback(deps.stt, wav, deps.sttTimeoutMs);
      for (const failure of outcome.failures) console.warn(`stt ${failure.provider} failed: ${failure.reason}`);
      if (!outcome.ok) return c.json({ error: "stt_failed", failures: outcome.failures }, 502);
      return c.json(outcome.result satisfies SttResult);
    },
  );

  route.post("/tts", async (c) => {
    const parsed = ttsSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid_request", detail: z.prettifyError(parsed.error) }, 400);
    if (deps.tts === null) return c.body(null, 204);
    try {
      const audio = await deps.tts.synthesize(parsed.data, AbortSignal.timeout(deps.ttsTimeoutMs));
      return c.body(audio.bytes.slice().buffer, 200, { "content-type": audio.contentType, "cache-control": "no-store" });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`tts ${deps.tts.name} failed: ${reason}`);
      return c.json({ error: "tts_failed", provider: deps.tts.name, reason }, 502);
    }
  });

  return route;
}

export function speechDepsFromEnv(): SpeechDeps {
  return {
    stt: sttProviders({
      sarvamKey: env.sarvamKey,
      groqKey: process.env.GROQ_API_KEY || null,
      deepgramKey: env.deepgramKey,
      whisperUrl: process.env.WHISPER_SERVER_URL || null,
    }),
    tts: ttsProvider({ sarvamKey: env.sarvamKey }),
    sttTimeoutMs: 4000,
    ttsTimeoutMs: 5000,
  };
}

export const speechRoute = createSpeechRoute(speechDepsFromEnv());
