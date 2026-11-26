import { ruleExtractor, type ExtractRequest, type ExtractionResult } from "@apniboli/core";
import type { LlmExtractor } from "./llm";

export type ExtractSource = "rules" | "llm" | "rules_fallback";

export interface ExtractDeps {
  readonly llm: LlmExtractor | null;
  readonly timeoutMs: number;
  readonly skipLlmAt: number;
  readonly now: () => Date;
}

export interface ExtractOutcome {
  readonly result: ExtractionResult;
  readonly source: ExtractSource;
  readonly ruleConfidence: number;
  readonly llmMs: number | null;
  readonly error: string | null;
}

export const LLM_TIMEOUT_MS = 2500;
export const SKIP_LLM_AT = 0.8;

export async function runExtraction(request: ExtractRequest, deps: ExtractDeps): Promise<ExtractOutcome> {
  const now = deps.now();
  const rules = ruleExtractor.analyze(request, now);
  if (rules.confidence >= deps.skipLlmAt || !deps.llm) {
    return { result: rules.result, source: "rules", ruleConfidence: rules.confidence, llmMs: null, error: null };
  }
  const controller = new AbortController();
  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`llm timed out after ${deps.timeoutMs}ms`));
    }, deps.timeoutMs);
  });
  try {
    const result = await Promise.race([deps.llm.extract(request, now, controller.signal), deadline]);
    return { result, source: "llm", ruleConfidence: rules.confidence, llmMs: performance.now() - started, error: null };
  } catch (error) {
    return {
      result: rules.result,
      source: "rules_fallback",
      ruleConfidence: rules.confidence,
      llmMs: performance.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}
