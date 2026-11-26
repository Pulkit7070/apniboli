import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { speechDepsFromEnv } from "./route";
import { wavProblem } from "./wav";

const inputs = process.argv.slice(2);
if (inputs.length === 0) {
  console.error("usage: tsx apps/server/src/speech/bench.ts <clip.wav | dir> ...");
  process.exit(1);
}

const files = inputs.flatMap((input) =>
  statSync(input).isDirectory()
    ? readdirSync(input)
        .filter((name) => name.endsWith(".wav"))
        .sort()
        .map((name) => join(input, name))
    : [input],
);

const { stt, sttTimeoutMs } = speechDepsFromEnv();
if (stt.length === 0) {
  console.error("no STT provider configured");
  process.exit(1);
}
console.log(`providers: ${stt.map((p) => p.name).join(", ")}  timeout: ${sttTimeoutMs} ms\n`);

const totals = new Map<string, number[]>();
for (const file of files) {
  const wav = new Uint8Array(readFileSync(file));
  const problem = wavProblem(wav);
  if (problem !== null) {
    console.log(`${basename(file)}: skipped, ${problem}`);
    continue;
  }
  for (const provider of stt) {
    const started = performance.now();
    let line: string;
    try {
      const result = await provider.transcribe(wav, AbortSignal.timeout(sttTimeoutMs));
      line = `${JSON.stringify(result.text)}  conf=${result.confidence ?? "-"}  lang=${result.language ?? "-"}`;
    } catch (error) {
      line = `ERROR ${error instanceof Error ? error.message : String(error)}`;
    }
    const ms = Math.round(performance.now() - started);
    totals.set(provider.name, [...(totals.get(provider.name) ?? []), ms]);
    console.log(`${basename(file).padEnd(18)} ${provider.name.padEnd(14)} ${String(ms).padStart(5)} ms  ${line}`);
  }
}

console.log("");
for (const [name, times] of totals) {
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  console.log(`${name.padEnd(14)} median ${median} ms  max ${sorted.at(-1) ?? 0} ms  over ${times.length} clips`);
}
