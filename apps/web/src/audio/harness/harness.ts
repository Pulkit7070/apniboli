import { createOfflineTranscriber, createVoiceIO, encodeWav } from "../index";

interface UtteranceReport {
  index: number;
  atMs: number;
  durationMs: number;
  rms: number;
  transcript?: { text: string; confidence: number | null; provider: string; ms: number };
  wavDecode?: { sampleRate: number; length: number; maxError: number };
}

const params = new URLSearchParams(location.search);
const mode = params.get("mode") ?? "listen";
const seconds = Number(params.get("seconds") ?? "20");
const out = document.getElementById("out") as HTMLPreElement;
const t0 = performance.now();
const now = () => Math.round(performance.now() - t0);
const events: Array<{ atMs: number; event: string }> = [];
const log = (event: string) => {
  events.push({ atMs: now(), event });
  out.textContent += `${now()} ${event}\n`;
};

async function decodeCheck(audio: Float32Array, sampleRate: number) {
  const context = new OfflineAudioContext(1, 1, sampleRate);
  const decoded = await context.decodeAudioData(await encodeWav(audio, sampleRate).arrayBuffer());
  const channel = decoded.getChannelData(0);
  let maxError = 0;
  for (let i = 0; i < audio.length; i++) maxError = Math.max(maxError, Math.abs((channel[i] ?? 0) - Math.max(-1, Math.min(1, audio[i] ?? 0))));
  return { sampleRate: decoded.sampleRate, length: decoded.length, maxError };
}

const frames: number[] = [];

async function listen() {
  const io = createVoiceIO({
    onFrame: (probability) => frames.push(Math.round(probability * 100) / 100),
    ...(params.get("tuning") === "library"
      ? { vad: { positiveSpeechThreshold: 0.3, negativeSpeechThreshold: 0.25, minSpeechMs: 400, redemptionMs: 1400, preSpeechPadMs: 800 } }
      : {}),
  });
  const captured: Array<{ audio: Float32Array; report: UtteranceReport }> = [];
  await io.start({
    onSpeechStart: () => log("speech-start"),
    onUtterance: (audio, sampleRate) => {
      const rms = Math.sqrt(audio.reduce((sum, v) => sum + v * v, 0) / audio.length);
      const report = { index: captured.length, atMs: now(), durationMs: Math.round((audio.length / sampleRate) * 1000), rms };
      captured.push({ audio, report });
      log(`utterance ${report.durationMs}ms`);
    },
  });
  log("listening");
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  await io.stop();
  log("stopped");
  const transcriber = createOfflineTranscriber();
  for (const { audio, report } of captured) {
    const started = performance.now();
    const result = await transcriber.transcribe(audio, 16000);
    report.transcript = { text: result.text, confidence: result.confidence, provider: result.provider, ms: Math.round(performance.now() - started) };
    report.wavDecode = await decodeCheck(audio, 16000);
    log(`transcript ${report.index}: ${result.text}`);
  }
  return { frameCount: frames.length, frames: params.has("frames") ? frames : undefined, utterances: captured.map((c) => c.report) };
}

function instrumentPlayback() {
  const play = HTMLMediaElement.prototype.play;
  const pause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    this.addEventListener("playing", () => log(`audio:playing t=${this.currentTime.toFixed(2)} of ${this.duration.toFixed(2)}s`), { once: true });
    this.addEventListener("ended", () => log("audio:ended"), { once: true });
    return play.call(this);
  };
  HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement) {
    if (!this.ended) log(`audio:pause at t=${this.currentTime.toFixed(2)}s`);
    return pause.call(this);
  };
  if (typeof speechSynthesis !== "undefined") {
    let speaking = speechSynthesis.speaking;
    log(`synthesis voices: ${speechSynthesis.getVoices().filter((v) => v.lang.startsWith("hi")).map((v) => v.name).join(",") || "none hi"}`);
    setInterval(() => {
      if (speechSynthesis.speaking !== speaking) {
        speaking = speechSynthesis.speaking;
        log(`synthesis:speaking=${speaking}`);
      }
    }, 10);
  }
}

async function bargeIn() {
  instrumentPlayback();
  let last = -1;
  const aec = params.get("aec") !== "off";
  const io = createVoiceIO({
    vad: {
      getStream: () =>
        navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: aec, noiseSuppression: true, autoGainControl: true } }),
    },
    onFrame: (probability) => {
      const bucket = Math.round(probability * 10);
      if (bucket !== last) log(`p=${probability.toFixed(2)}`);
      last = bucket;
    },
  });
  await io.start({
    onSpeechStart: () => log("handler:onSpeechStart"),
    onUtterance: (audio) => log(`handler:onUtterance ${Math.round(audio.length / 16)}ms`),
  });
  log("listening");
  await new Promise((resolve) => setTimeout(resolve, Number(params.get("waitMs") ?? "0")));
  log(`online=${navigator.onLine}`);
  const text = params.get("text") ?? "नमस्ते, मैं आपका पंजीकरण करने आई हूँ। कृपया मुझे अपना पूरा नाम बताइए, फिर अपनी उम्र, फिर अपने गाँव का नाम, और फिर अपना मोबाइल नंबर। धन्यवाद।";
  if (params.has("warm")) {
    log("warm:begin");
    await io.speak({ text: "जी हाँ, धन्यवाद।", lang: "hi-IN", purpose: "affirmation" });
    log("warm:end");
    await new Promise((resolve) => setTimeout(resolve, Number(params.get("gapMs") ?? "0")));
  }
  log("speak:begin");
  await io.speak({ text, lang: "hi-IN", purpose: "question" });
  log("speak:resolved");
  log(`hi voices now: ${speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").startsWith("hi")).map((v) => `${v.name}(${v.lang})`).join(",") || "none"}`);
  await new Promise((resolve) => setTimeout(resolve, 4000));
  await io.stop();
  log("stopped");
  return {};
}

async function probe() {
  const results: Record<string, unknown> = {};
  for (const [label, audio] of [
    ["raw", { echoCancellation: false, noiseSuppression: false, autoGainControl: false }],
    ["processed", { echoCancellation: true, noiseSuppression: true, autoGainControl: true }],
  ] as const) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const buffer = new Float32Array(analyser.fftSize);
    let peak = 0;
    const end = performance.now() + 6000;
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(buffer);
      for (const v of buffer) peak = Math.max(peak, Math.abs(v));
      await new Promise((r) => setTimeout(r, 20));
    }
    results[label] = { peak, contextState: context.state, sampleRate: context.sampleRate, settings: stream.getAudioTracks()[0]?.getSettings() };
    stream.getTracks().forEach((t) => t.stop());
    await context.close();
  }
  return results;
}

async function run() {
  try {
    const result = mode === "bargein" ? await bargeIn() : mode === "probe" ? await probe() : await listen();
    Object.assign(window, { __result: { mode, ok: true, events, ...result } });
  } catch (error) {
    log(`error ${String(error)}`);
    Object.assign(window, { __result: { mode, ok: false, events, error: String(error) } });
  }
}

document.getElementById("run")?.addEventListener("click", () => void run());
if (params.has("auto")) void run();
