import { describe, expect, it } from "vitest";
import { encodeWav } from "./wav";

async function parse(blob: Blob) {
  const view = new DataView(await blob.arrayBuffer());
  const text = (offset: number) => String.fromCharCode(...new Uint8Array(view.buffer, offset, 4));
  const dataBytes = view.getUint32(40, true);
  const samples = Array.from({ length: dataBytes / 2 }, (_, i) => view.getInt16(44 + i * 2, true));
  return {
    riff: text(0),
    riffSize: view.getUint32(4, true),
    wave: text(8),
    fmt: text(12),
    fmtSize: view.getUint32(16, true),
    format: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    byteRate: view.getUint32(28, true),
    blockAlign: view.getUint16(32, true),
    bitsPerSample: view.getUint16(34, true),
    data: text(36),
    dataBytes,
    samples,
    totalBytes: view.byteLength,
  };
}

describe("encodeWav", () => {
  it("writes a 16-bit PCM mono RIFF header", async () => {
    const blob = encodeWav(new Float32Array(16000), 16000);
    expect(blob.type).toBe("audio/wav");
    const wav = await parse(blob);
    expect(wav).toMatchObject({
      riff: "RIFF",
      riffSize: 36 + 32000,
      wave: "WAVE",
      fmt: "fmt ",
      fmtSize: 16,
      format: 1,
      channels: 1,
      sampleRate: 16000,
      byteRate: 32000,
      blockAlign: 2,
      bitsPerSample: 16,
      data: "data",
      dataBytes: 32000,
      totalBytes: 44 + 32000,
    });
  });

  it("quantizes samples and clips out-of-range values", async () => {
    const wav = await parse(encodeWav(new Float32Array([0, 0.5, -0.5, 1, -1, 1.7, -3, Number.NaN]), 8000));
    expect(wav.sampleRate).toBe(8000);
    expect(wav.samples).toEqual([0, 16384, -16384, 32767, -32768, 32767, -32768, 0]);
  });

  it("round-trips a sine wave within one quantization step", async () => {
    const audio = Float32Array.from({ length: 4800 }, (_, i) => 0.8 * Math.sin((2 * Math.PI * 440 * i) / 48000));
    const wav = await parse(encodeWav(audio, 48000));
    const maxError = Math.max(...wav.samples.map((value, i) => Math.abs(value / 32768 - (audio[i] ?? 0))));
    expect(wav.samples).toHaveLength(audio.length);
    expect(maxError).toBeLessThan(1 / 16384);
  });

  it("encodes an empty buffer as a valid header", async () => {
    const wav = await parse(encodeWav(new Float32Array(0), 16000));
    expect(wav).toMatchObject({ riffSize: 36, dataBytes: 0, totalBytes: 44 });
  });
});
