import type { TtsRequest } from "@apniboli/core";

export interface TtsAudio {
  readonly bytes: Uint8Array;
  readonly contentType: string;
}

export interface TtsProvider {
  readonly name: string;
  synthesize(request: TtsRequest, signal: AbortSignal): Promise<TtsAudio>;
}

export function sarvamTts(key: string): TtsProvider {
  return {
    name: "sarvam",
    async synthesize(request, signal) {
      const response = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        headers: { "api-subscription-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          text: request.text,
          language_code: request.lang,
          model: "bulbul:v3",
          speaker: "priya",
          speech_sample_rate: 24000,
          output_audio_codec: "mp3",
        }),
        signal,
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(`HTTP ${response.status} ${body.slice(0, 200)}`.trim());
      }
      const json = (await response.json()) as { audios?: readonly string[] };
      const audio = json.audios?.[0];
      if (!audio) throw new Error("response has no audio");
      return { bytes: Buffer.from(audio, "base64"), contentType: "audio/mpeg" };
    },
  };
}

export function ttsProvider(config: { readonly sarvamKey: string | null }): TtsProvider | null {
  return config.sarvamKey ? sarvamTts(config.sarvamKey) : null;
}
