import type { VoiceIO } from "@apniboli/core";
import type { MicVAD, RealTimeVADOptions } from "@ricky0123/vad-web";
import { assetUrl, vadAssetPath } from "./assets";
import { createSpeaker, type Speaker } from "./speaker";

export const VAD_SAMPLE_RATE = 16000;

export const vadTuning = {
  model: "v5",
  positiveSpeechThreshold: 0.5,
  negativeSpeechThreshold: 0.35,
  minSpeechMs: 96,
  redemptionMs: 800,
  preSpeechPadMs: 320,
} as const satisfies Partial<RealTimeVADOptions>;

export const bargeInThresholds = {
  positiveSpeechThreshold: 0.7,
  negativeSpeechThreshold: 0.5,
} as const;

const micConstraints: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

function acquireMicrophone(): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    const request = navigator.mediaDevices.getUserMedia({ audio: micConstraints });
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      reject(new Error("Microphone permission was not granted in time"));
    }, 6000);

    request.then((stream) => {
      clearTimeout(timeout);
      if (timedOut) {
        for (const track of stream.getTracks()) track.stop();
      } else {
        resolve(stream);
      }
    }, (error: unknown) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

export interface VoiceIOOptions {
  readonly vad?: Partial<RealTimeVADOptions>;
  readonly onFrame?: (probability: number) => void;
}

export function createVoiceIO(options: VoiceIOOptions = {}): VoiceIO {
  let vad: MicVAD | null = null;
  let starting: Promise<void> | null = null;

  const speaker: Speaker = createSpeaker((speaking) => {
    vad?.setOptions(
      speaking
        ? bargeInThresholds
        : {
            positiveSpeechThreshold: options.vad?.positiveSpeechThreshold ?? vadTuning.positiveSpeechThreshold,
            negativeSpeechThreshold: options.vad?.negativeSpeechThreshold ?? vadTuning.negativeSpeechThreshold,
          },
    );
  });

  return {
    start(handlers) {
      if (starting) return starting;
      starting = (async () => {
        const { MicVAD } = await import("@ricky0123/vad-web");
        const created = await MicVAD.new({
          ...vadTuning,
          baseAssetPath: assetUrl(vadAssetPath),
          onnxWASMBasePath: assetUrl(vadAssetPath),
          startOnLoad: false,
          getStream: acquireMicrophone,
          resumeStream: acquireMicrophone,
          ortConfig: (ort) => {
            ort.env.logLevel = "error";
            ort.env.wasm.numThreads = 1;
          },
          onSpeechRealStart: () => {
            if (speaker.speaking) speaker.stop();
            handlers.onSpeechStart();
          },
          onSpeechEnd: (audio) => handlers.onUtterance(audio, VAD_SAMPLE_RATE),
          onFrameProcessed: (probabilities) => options.onFrame?.(probabilities.isSpeech),
          ...options.vad,
        });
        await created.start();
        vad = created;
        if (speaker.speaking) created.setOptions(bargeInThresholds);
      })();
      starting.catch(() => {
        starting = null;
      });
      return starting;
    },
    async speak(utterance) {
      await speaker.speak(utterance);
    },
    stopSpeaking() {
      speaker.stop();
    },
    async stop() {
      speaker.stop();
      const pending = starting;
      starting = null;
      await pending?.catch(() => {});
      const current = vad;
      vad = null;
      if (current) await current.destroy();
    },
  };
}
