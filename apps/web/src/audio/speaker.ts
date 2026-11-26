import { API, type Lang, type TtsRequest, type Utterance } from "@apniboli/core";

const TTS_TIMEOUT_MS = 8000;
const VOICE_WAIT_MS = 1500;
const BROWSER_PLAYBACK_TIMEOUT_MS = 15000;

export type SpeechRoute = "server" | "browser" | "none";

interface Playback {
  readonly interrupted: boolean;
  readonly signal: AbortSignal;
  stop(): void;
  onStop(stop: () => void): void;
}

export interface Speaker {
  speak(utterance: Utterance): Promise<SpeechRoute>;
  stop(): void;
  readonly speaking: boolean;
}

export function createSpeaker(onPlaybackChange: (speaking: boolean) => void = () => {}): Speaker {
  let current: Playback | null = null;

  const begin = (): Playback => {
    current?.stop();
    const controller = new AbortController();
    let stops: Array<() => void> = [];
    const playback: Playback & { interrupted: boolean } = {
      interrupted: false,
      stop() {
        if (playback.interrupted) return;
        playback.interrupted = true;
        controller.abort();
        for (const stop of stops) stop();
        stops = [];
      },
      signal: controller.signal,
      onStop(stop: () => void) {
        if (playback.interrupted) stop();
        else stops.push(stop);
      },
    };
    current = playback;
    onPlaybackChange(true);
    return playback;
  };

  const end = (playback: Playback) => {
    if (current !== playback) return;
    current = null;
    onPlaybackChange(false);
  };

  return {
    get speaking() {
      return current !== null;
    },
    stop() {
      const playback = current;
      if (!playback) return;
      playback.stop();
      end(playback);
    },
    async speak(utterance) {
      const playback = begin();
      try {
        const audio = await fetchTts(utterance, playback.signal);
        if (playback.interrupted) return "none";
        if (audio && (await playBlob(audio, playback.onStop))) return "server";
        if (playback.interrupted) return "none";
        return (await speakInBrowser(utterance.text, utterance.lang, playback.onStop)) ? "browser" : "none";
      } finally {
        end(playback);
      }
    },
  };
}

async function fetchTts(utterance: Utterance, signal: AbortSignal): Promise<Blob | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const body: TtsRequest = { text: utterance.text, lang: utterance.lang };
  try {
    const response = await fetch(API.tts, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(TTS_TIMEOUT_MS)]),
    });
    if (response.status !== 200) return null;
    const blob = await response.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

function playBlob(blob: Blob, onStop: (stop: () => void) => void): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  const element = new Audio(url);
  return new Promise<boolean>((resolve) => {
    let started = false;
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      element.onended = null;
      element.onerror = null;
      element.pause();
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    element.onended = () => finish(true);
    element.onerror = () => finish(started);
    onStop(() => finish(true));
    element.play().then(
      () => {
        started = true;
      },
      () => finish(false),
    );
  });
}

async function speakInBrowser(text: string, lang: Lang, onStop: (stop: () => void) => void): Promise<boolean> {
  if (typeof speechSynthesis === "undefined") return false;
  const voice = await pickVoice(lang);
  if (!voice) return false;
  return new Promise<boolean>((resolve) => {
    const spoken = new SpeechSynthesisUtterance(text);
    spoken.lang = lang;
    spoken.voice = voice;
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      spoken.onend = null;
      spoken.onerror = null;
      resolve(ok);
    };
    const timeout = setTimeout(() => {
      finish(false);
      speechSynthesis.cancel();
    }, BROWSER_PLAYBACK_TIMEOUT_MS);
    spoken.onend = () => finish(true);
    spoken.onerror = (event) => finish(event.error === "interrupted" || event.error === "canceled");
    onStop(() => {
      speechSynthesis.cancel();
      finish(true);
    });
    if (done) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(spoken);
  });
}

async function pickVoice(lang: Lang): Promise<SpeechSynthesisVoice | null> {
  let voices = speechSynthesis.getVoices();
  if (voices.length === 0) {
    voices = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      const timer = setTimeout(() => resolve(speechSynthesis.getVoices()), VOICE_WAIT_MS);
      speechSynthesis.addEventListener(
        "voiceschanged",
        () => {
          clearTimeout(timer);
          resolve(speechSynthesis.getVoices());
        },
        { once: true },
      );
    });
  }
  const prefix = lang.slice(0, 2);
  const normalized = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-");
  return (
    voices.find((voice) => normalized(voice) === lang) ??
    voices.find((voice) => normalized(voice).startsWith(prefix)) ??
    null
  );
}
