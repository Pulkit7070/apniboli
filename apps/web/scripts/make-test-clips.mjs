import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const RATE = 16000;
const outDir = resolve(process.argv[2] ?? "audio-clips");
const voice = process.env.SAY_VOICE ?? "Lekha";

function readWav(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let offset = 12;
  let rate = 0;
  while (offset + 8 <= view.byteLength) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt ") rate = view.getUint32(offset + 12, true);
    if (id === "data") {
      const samples = new Float32Array(size / 2);
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(offset + 8 + i * 2, true) / 32768;
      return { rate, samples };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error("no data chunk");
}

function writeWav(samples) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write("WAVEfmt ", 8, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, i) => buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), 44 + i * 2));
  return buffer;
}

function trim(samples) {
  const window = RATE / 100;
  const threshold = 0.01;
  const loud = (start) => {
    let sum = 0;
    for (let i = start; i < start + window && i < samples.length; i++) sum += samples[i] ** 2;
    return Math.sqrt(sum / window) > threshold;
  };
  let start = 0;
  while (start < samples.length && !loud(start)) start += window;
  let end = samples.length - window;
  while (end > start && !loud(end)) end -= window;
  return samples.slice(start, end + window);
}

async function synth(text, rate) {
  const base = join(outDir, `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  execFileSync("say", ["-v", voice, "-r", String(rate), "-o", `${base}.aiff`, text]);
  execFileSync("afconvert", ["-f", "WAVE", "-d", `LEI16@${RATE}`, "-c", "1", `${base}.aiff`, `${base}.wav`]);
  const wav = readWav(await readFile(`${base}.wav`));
  execFileSync("rm", ["-f", `${base}.aiff`, `${base}.wav`]);
  if (wav.rate !== RATE) throw new Error(`unexpected rate ${wav.rate}`);
  return trim(wav.samples);
}

async function synthToLength(text, targetMs) {
  let best = null;
  for (let rate = 120; rate <= 500; rate += 20) {
    const samples = await synth(text, rate);
    const ms = (samples.length / RATE) * 1000;
    if (!best || Math.abs(ms - targetMs) < Math.abs(best.ms - targetMs)) best = { samples, ms, rate };
  }
  return best;
}

const silence = (ms) => new Float32Array(Math.round((RATE * ms) / 1000));

function concat(parts) {
  const out = new Float32Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

await mkdir(outDir, { recursive: true });

const haan = await synthToLength("हाँ", 250);
const nahi = await synthToLength("नहीं", 300);
const ji = await synthToLength("जी", 250);
const name = { samples: await synth("मेरा नाम सुनीता देवी है", 180) };
const age = { samples: await synth("मेरी उम्र पच्चीस साल है", 180) };

const segments = [
  ["haan", haan],
  ["nahi", nahi],
  ["ji", ji],
  ["name", name],
  ["age", age],
];

const parts = [silence(1500)];
const manifest = [];
let cursor = parts[0].length;
for (const [label, segment] of segments) {
  manifest.push({
    label,
    startMs: Math.round((cursor / RATE) * 1000),
    durationMs: Math.round((segment.samples.length / RATE) * 1000),
    sayRate: segment.rate ?? 180,
  });
  parts.push(segment.samples, silence(2000));
  cursor += segment.samples.length + RATE * 2;
}
parts.push(silence(2000));

await writeFile(join(outDir, "mixed.wav"), writeWav(concat(parts)));
await writeFile(join(outDir, "haan-only.wav"), writeWav(concat([silence(1500), haan.samples, silence(3000)])));
await writeFile(join(outDir, "bargein.wav"), writeWav(concat([silence(3000), name.samples, silence(3000)])));
await writeFile(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest, null, 2));
