import type { SttResult, Transcriber } from "@apniboli/core";
import type { Model } from "vosk-browser";
import type { ServerMessageResult } from "vosk-browser/dist/interfaces";
import { assetUrl, voskModelPath } from "./assets";

const VOSK_LOG_LEVEL = -1;
const RECOGNIZE_TIMEOUT_MS = 30000;

type RecognizerReply =
  | { readonly event: "result"; readonly result: ServerMessageResult["result"] }
  | { readonly event: "partialresult" }
  | { readonly event: "error"; readonly error: string };

export function createOfflineTranscriber(modelUrl?: string): Transcriber {
  let model: Promise<Model> | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  const loadModel = () => {
    if (!model) {
      model = loadVosk(modelUrl ?? assetUrl(voskModelPath));
      model.catch(() => {
        model = null;
      });
    }
    return model;
  };

  return {
    name: "vosk",
    transcribe(audio, sampleRate, hints) {
      const run = queue.then(async () => recognize(await loadModel(), audio, sampleRate, hints?.words));
      queue = run.catch(() => {});
      return run;
    },
  };
}

async function loadVosk(url: string): Promise<Model> {
  const { Model } = await import("vosk-browser");
  const model = new Model(url, VOSK_LOG_LEVEL);
  return new Promise<Model>((resolve, reject) => {
    model.on("load", (message) => {
      if (message.event === "load" && message.result) resolve(model);
      else reject(new Error(`vosk model failed to load from ${url}`));
    });
    model.on("error", (message) => {
      model.terminate();
      reject(new Error(message.event === "error" ? message.error : `vosk model failed to load from ${url}`));
    });
  });
}

function recognize(model: Model, audio: Float32Array, sampleRate: number, words?: readonly string[]): Promise<SttResult> {
  const recognizer = words?.length ? new model.KaldiRecognizer(sampleRate, JSON.stringify([...words, "[unk]"])) : new model.KaldiRecognizer(sampleRate);
  return new Promise<SttResult>((resolve, reject) => {
    const texts: string[] = [];
    const confidences: number[] = [];
    let replies = 0;
    const timer = setTimeout(() => fail(`vosk gave no result within ${RECOGNIZE_TIMEOUT_MS} ms`), RECOGNIZE_TIMEOUT_MS);
    const fail = (error: string) => {
      clearTimeout(timer);
      recognizer.remove();
      reject(new Error(error));
    };
    const handle = (reply: RecognizerReply) => {
      if (reply.event === "error") {
        fail(reply.error);
        return;
      }
      if (reply.event === "result") {
        if (reply.result.text) texts.push(reply.result.text);
        for (const word of reply.result.result ?? []) confidences.push(word.conf);
      }
      replies += 1;
      if (replies < 2) return;
      clearTimeout(timer);
      recognizer.remove();
      resolve({
        text: texts.join(" ").trim(),
        language: "hi",
        confidence: confidences.length ? confidences.reduce((sum, conf) => sum + conf, 0) / confidences.length : null,
        provider: "vosk",
      });
    };
    recognizer.on("result", (message) => handle(message as RecognizerReply));
    recognizer.on("partialresult", (message) => handle(message as RecognizerReply));
    recognizer.on("error", (message) => handle(message as RecognizerReply));
    recognizer.setWords(true);
    recognizer.acceptWaveformFloat(audio.slice(), sampleRate);
    recognizer.retrieveFinalResult();
  });
}
