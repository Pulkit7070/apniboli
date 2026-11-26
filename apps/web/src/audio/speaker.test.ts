import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createSpeaker } from "./speaker";

const prompt = { text: "फिर मिलेंगे।", lang: "hi-IN", purpose: "summary" } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
  vi.stubGlobal("SpeechSynthesisUtterance", class {
    constructor(readonly text: string) {}
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("leaves the registration unblocked when no Hindi voice is installed", async () => {
  const speak = vi.fn();
  vi.stubGlobal("speechSynthesis", { getVoices: () => [{ lang: "en-US" }], speak });

  const speaker = createSpeaker();
  expect(await speaker.speak(prompt)).toBe("none");
  expect(speaker.speaking).toBe(false);
  expect(speak).not.toHaveBeenCalled();
});

test("releases playback when a browser voice never reports completion", async () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  vi.stubGlobal("speechSynthesis", { getVoices: () => [{ lang: "hi-IN" }], speak, cancel });

  const speaker = createSpeaker();
  const playback = speaker.speak(prompt);
  await vi.advanceTimersByTimeAsync(0);
  expect(speak).toHaveBeenCalledOnce();
  expect(speaker.speaking).toBe(true);

  await vi.advanceTimersByTimeAsync(15000);
  await expect(playback).resolves.toBe("none");
  expect(speaker.speaking).toBe(false);
  expect(cancel).toHaveBeenCalledTimes(2);
});
