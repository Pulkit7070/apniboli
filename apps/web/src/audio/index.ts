import type { Transcriber, VoiceIO } from "@apniboli/core";

export function createVoiceIO(): VoiceIO {
  throw new Error("voice io not implemented");
}

export function createOfflineTranscriber(): Transcriber {
  throw new Error("offline transcriber not implemented");
}

export function encodeWav(_audio: Float32Array, _sampleRate: number): Blob {
  throw new Error("encodeWav not implemented");
}
