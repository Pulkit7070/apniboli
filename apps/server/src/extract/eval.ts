import { ruleExtractor, type ExtractionResult } from "@apniboli/core";
import { GOLDEN, GOLDEN_NOW, matches, type GoldenCase } from "./golden";
import { LLM_TIMEOUT_MS, SKIP_LLM_AT, runExtraction } from "./pipeline";
import { LlmRateLimitError } from "./llm";
import { defaultExtractDeps } from "./route";

interface Row {
  readonly id: string;
  readonly ok: boolean;
  readonly ms: number;
  readonly got: string;
  readonly note: string;
}

const show = (r: ExtractionResult): string => {
  const { heard: _heard, ...rest } = r;
  return JSON.stringify(rest);
};

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;
}

function report(label: string, rows: readonly Row[]): void {
  const passed = rows.filter((r) => r.ok).length;
  const ms = rows.map((r) => r.ms);
  const mean = ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length);
  console.log(`\n== ${label}: ${passed}/${rows.length} correct (${((100 * passed) / rows.length).toFixed(1)}%)`);
  console.log(`   latency ms: mean ${mean.toFixed(1)}, p50 ${percentile(ms, 50).toFixed(1)}, p95 ${percentile(ms, 95).toFixed(1)}, max ${Math.max(...ms).toFixed(1)}`);
  for (const r of rows.filter((x) => !x.ok)) console.log(`   MISS ${r.id}: got ${r.got}${r.note ? ` (${r.note})` : ""}`);
}

async function time<T>(fn: () => Promise<T>): Promise<[T, number]> {
  const t = performance.now();
  const value = await fn();
  return [value, performance.now() - t];
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const PACE_MS = Number(process.env.EVAL_PACE_MS ?? 21_000);

const deps = defaultExtractDeps();
const llm = deps.llm;

const ruleRows: Row[] = [];
for (const c of GOLDEN) {
  const [analysis, ms] = await time(async () => ruleExtractor.analyze(c.request, GOLDEN_NOW));
  ruleRows.push({ id: c.id, ok: matches(c.expected, analysis.result), ms, got: show(analysis.result), note: `conf ${analysis.confidence}` });
}
report("rules", ruleRows);

const byDialect = (rows: readonly Row[], cases: readonly GoldenCase[]) =>
  [...new Set(cases.map((c) => c.dialect))]
    .map((d) => {
      const ids = new Set(cases.filter((c) => c.dialect === d).map((c) => c.id));
      const sub = rows.filter((r) => ids.has(r.id));
      return `${d} ${sub.filter((r) => r.ok).length}/${sub.length}`;
    })
    .join(", ");
console.log(`   by dialect: ${byDialect(ruleRows, GOLDEN)}`);

if (!llm) {
  console.log("\nGROQ_API_KEY is not set, so the LLM path was not run.");
} else {
  const llmRows: Row[] = [];
  for (const c of GOLDEN) {
    for (let attempt = 1; ; attempt++) {
      try {
        const signal = AbortSignal.timeout(10_000);
        const [result, ms] = await time(() => llm.extract(c.request, GOLDEN_NOW, signal));
        llmRows.push({ id: c.id, ok: matches(c.expected, result), ms, got: show(result), note: ms > LLM_TIMEOUT_MS ? "over budget" : "" });
        break;
      } catch (error) {
        if (error instanceof LlmRateLimitError && attempt < 8) {
          await sleep(error.retryAfterMs + 500);
          continue;
        }
        llmRows.push({ id: c.id, ok: false, ms: 0, got: "error", note: error instanceof Error ? error.message : String(error) });
        break;
      }
    }
  }
  report(`llm alone (${llm.name})`, llmRows);
  console.log(`   by dialect: ${byDialect(llmRows, GOLDEN)}`);

  const hybridRows: Row[] = [];
  const sources = new Map<string, number>();
  for (const c of GOLDEN) {
    if (ruleExtractor.analyze(c.request, GOLDEN_NOW).confidence < SKIP_LLM_AT) await sleep(PACE_MS);
    const [outcome, ms] = await time(() =>
      runExtraction(c.request, { llm, timeoutMs: LLM_TIMEOUT_MS, skipLlmAt: SKIP_LLM_AT, now: () => GOLDEN_NOW }),
    );
    sources.set(outcome.source, (sources.get(outcome.source) ?? 0) + 1);
    hybridRows.push({ id: c.id, ok: matches(c.expected, outcome.result), ms, got: show(outcome.result), note: outcome.error ?? outcome.source });
  }
  report(`server pipeline (rules first, llm below ${SKIP_LLM_AT})`, hybridRows);
  console.log(`   by dialect: ${byDialect(hybridRows, GOLDEN)}`);
  console.log(`   answered by: ${[...sources].map(([k, v]) => `${k} ${v}`).join(", ")}`);
}
