import { describe, expect, it } from "vitest";
import type { ExtractRequest, ExtractionResult, Extractor, Transcriber } from "@apniboli/core";
import { createFallbackExtractor, createFallbackTranscriber, type Route } from "./fallback";
import { HttpError, createOnlineExtractor, createOnlineTranscriber } from "./online";

const request: ExtractRequest = { sessionId: "s1", activeField: "age", awaiting: "answer", transcript: "चौबीस", answered: {}, recentTurns: [] };
const unclear: ExtractionResult = { intent: "unclear", heard: "x", reason: "offline" };

function recordingFetch(response: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response();
  };
  return { calls, fetchImpl };
}

describe("online transcriber and extractor", () => {
  it("posts WAV to /api/stt and returns the SttResult", async () => {
    const wav = new Blob([new Uint8Array(44)], { type: "audio/wav" });
    const { calls, fetchImpl } = recordingFetch(() => Response.json({ text: "चौबीस", language: "hi", confidence: 0.9, provider: "sarvam" }));
    const stt = createOnlineTranscriber({ encodeWav: () => wav, fetch: fetchImpl });
    const result = await stt.transcribe(new Float32Array(16), 16000);
    expect(result.text).toBe("चौबीस");
    expect(calls[0]?.url).toBe("/api/stt");
    expect(calls[0]?.init.body).toBe(wav);
    expect(new Headers(calls[0]?.init.headers).get("content-type")).toBe("audio/wav");
  });

  it("throws HttpError on 503 and rejects malformed bodies", async () => {
    const down = createOnlineExtractor({ fetch: recordingFetch(() => new Response("", { status: 503 })).fetchImpl });
    await expect(down.extract(request)).rejects.toBeInstanceOf(HttpError);
    const junk = createOnlineExtractor({ fetch: recordingFetch(() => Response.json({ intent: "answer", heard: "x" })).fetchImpl });
    await expect(junk.extract(request)).rejects.toThrow(/malformed/);
  });

  it("posts the ExtractRequest as JSON", async () => {
    const { calls, fetchImpl } = recordingFetch(() => Response.json({ intent: "answer", field: "age", value: { kind: "number", value: 24 }, confidence: 0.9, heard: "चौबीस" }));
    const result = await createOnlineExtractor({ fetch: fetchImpl }).extract(request);
    expect(result.intent).toBe("answer");
    expect(calls[0]?.url).toBe("/api/extract");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(request);
  });
});

describe("connectivity fallback", () => {
  const offlineExtractor = (counter: { made: number; calls: number }): (() => Extractor) => () => {
    counter.made++;
    return { name: "rules", extract: async () => (counter.calls++, unclear) };
  };

  it("uses online when online and it succeeds, without creating the offline one", async () => {
    const counter = { made: 0, calls: 0 };
    const routes: Route[] = [];
    const extractor = createFallbackExtractor({
      online: { name: "llm", extract: async () => ({ intent: "repeat_request", heard: "फिर से" }) },
      offline: offlineExtractor(counter),
      isOnline: () => true,
      onRoute: (route) => routes.push(route),
    });
    expect((await extractor.extract(request)).intent).toBe("repeat_request");
    expect(counter).toEqual({ made: 0, calls: 0 });
    expect(routes).toEqual(["online"]);
  });

  it("falls back per turn on failure and goes straight offline when navigator is offline", async () => {
    const counter = { made: 0, calls: 0 };
    let online = true;
    let onlineCalls = 0;
    const routes: Route[] = [];
    const extractor = createFallbackExtractor({
      online: { name: "llm", extract: async () => (onlineCalls++, Promise.reject(new HttpError(503, "/api/extract"))) },
      offline: offlineExtractor(counter),
      isOnline: () => online,
      onRoute: (route) => routes.push(route),
    });
    await extractor.extract(request);
    online = false;
    await extractor.extract(request);
    expect(onlineCalls).toBe(1);
    expect(counter).toEqual({ made: 1, calls: 2 });
    expect(routes).toEqual(["offline", "offline"]);
  });

  it("falls back to the offline transcriber when /api/stt fails", async () => {
    const online: Transcriber = { name: "stt", transcribe: () => Promise.reject(new TypeError("Failed to fetch")) };
    const offline: Transcriber = { name: "vosk", transcribe: async () => ({ text: "हाँ", language: "hi", confidence: null, provider: "vosk" }) };
    const transcriber = createFallbackTranscriber({ online, offline: () => offline, isOnline: () => true });
    expect((await transcriber.transcribe(new Float32Array(1), 16000)).provider).toBe("vosk");
  });
});
