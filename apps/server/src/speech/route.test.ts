import { describe, expect, it } from "vitest";
import type { SttResult } from "@apniboli/core";
import { createSpeechRoute, type SpeechDeps } from "./route";
import type { SttProvider } from "./stt";
import type { TtsProvider } from "./tts";
import { wavProblem } from "./wav";

function wav(options: { rate?: number; channels?: number; bits?: number; filler?: boolean } = {}): Uint8Array {
  const rate = options.rate ?? 16000;
  const channels = options.channels ?? 1;
  const bits = options.bits ?? 16;
  const samples = 320;
  const filler = options.filler ? 12 : 0;
  const bytes = new Uint8Array(44 + filler + samples * 2);
  const view = new DataView(bytes.buffer);
  const write = (offset: number, text: string) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, (rate * channels * bits) / 8, true);
  view.setUint16(32, (channels * bits) / 8, true);
  view.setUint16(34, bits, true);
  let offset = 36;
  if (options.filler) {
    write(offset, "FLLR");
    view.setUint32(offset + 4, 4, true);
    offset += 12;
  }
  write(offset, "data");
  view.setUint32(offset + 4, samples * 2, true);
  return bytes;
}

function stt(name: string, behavior: "ok" | "fail" | "hang"): SttProvider {
  return {
    name,
    transcribe(_wav, signal) {
      if (behavior === "ok") return Promise.resolve({ text: "हाँ", language: "hi-IN", confidence: 0.9, provider: name });
      if (behavior === "fail") return Promise.reject(new Error("HTTP 500"));
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    },
  };
}

function app(overrides: Partial<SpeechDeps>) {
  return createSpeechRoute({ stt: [], tts: null, sttTimeoutMs: 50, ttsTimeoutMs: 50, ...overrides });
}

const postWav = (body: Uint8Array) => ({ method: "POST", body: body.slice(), headers: { "content-type": "audio/wav" } });

describe("wavProblem", () => {
  it("accepts 16 kHz mono 16-bit PCM with extra chunks before data", () => {
    expect(wavProblem(wav({ filler: true }))).toBeNull();
  });

  it("rejects other sample rates and channel counts", () => {
    expect(wavProblem(wav({ rate: 48000 }))).toMatch(/48000 Hz/);
    expect(wavProblem(wav({ channels: 2 }))).toMatch(/2 ch/);
  });
});

describe("POST /stt", () => {
  it("returns 503 when no provider is configured", async () => {
    const res = await app({}).request("/stt", postWav(wav()));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "no_stt_provider" });
  });

  it("returns 400 for audio that is not 16 kHz mono WAV", async () => {
    const res = await app({ stt: [stt("a", "ok")] }).request("/stt", postWav(wav({ rate: 44100 })));
    expect(res.status).toBe(400);
  });

  it("falls through failing and hanging providers to the next one", async () => {
    const res = await app({ stt: [stt("a", "fail"), stt("b", "hang"), stt("c", "ok")] }).request("/stt", postWav(wav()));
    expect(res.status).toBe(200);
    expect(((await res.json()) as SttResult).provider).toBe("c");
  });

  it("returns 502 with each failure when every provider fails", async () => {
    const res = await app({ stt: [stt("a", "fail"), stt("b", "hang")] }).request("/stt", postWav(wav()));
    expect(res.status).toBe(502);
    const body = (await res.json()) as { failures: { provider: string; reason: string }[] };
    expect(body.failures.map((f) => f.provider)).toEqual(["a", "b"]);
    expect(body.failures[1]?.reason).toMatch(/timed out/);
  });
});

describe("POST /tts", () => {
  it("returns 204 when no provider is configured", async () => {
    const res = await app({}).request("/tts", { method: "POST", body: JSON.stringify({ text: "नमस्ते", lang: "hi-IN" }) });
    expect(res.status).toBe(204);
  });

  it("rejects an unknown language", async () => {
    const res = await app({}).request("/tts", { method: "POST", body: JSON.stringify({ text: "hi", lang: "fr-FR" }) });
    expect(res.status).toBe(400);
  });

  it("returns provider audio with its content type", async () => {
    const tts: TtsProvider = {
      name: "fake",
      synthesize: () => Promise.resolve({ bytes: new Uint8Array([1, 2, 3]), contentType: "audio/mpeg" }),
    };
    const res = await app({ tts }).request("/tts", { method: "POST", body: JSON.stringify({ text: "जी", lang: "hi-IN" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
});
