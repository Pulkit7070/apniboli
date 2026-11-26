import { Hono } from "hono";
import "../env";
import { createGroqExtractor } from "./llm";
import { LLM_TIMEOUT_MS, SKIP_LLM_AT, runExtraction, type ExtractDeps } from "./pipeline";
import { parseExtractRequest } from "./request";

export function createExtractRoute(deps: ExtractDeps): Hono {
  const route = new Hono();
  route.post("/extract", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "body must be JSON" }, 400);
    }
    const parsed = parseExtractRequest(body);
    if (!parsed.ok) return c.json({ error: "invalid ExtractRequest", issues: parsed.issues }, 400);
    const outcome = await runExtraction(parsed.request, deps);
    if (outcome.error) console.warn(`extract: llm failed, using rules: ${outcome.error}`);
    c.header("x-extractor", outcome.source);
    return c.json(outcome.result);
  });
  return route;
}

export function defaultExtractDeps(): ExtractDeps {
  const apiKey = process.env.GROQ_API_KEY;
  return {
    llm: apiKey ? createGroqExtractor({ apiKey, model: process.env.GROQ_MODEL || "openai/gpt-oss-120b" }) : null,
    timeoutMs: LLM_TIMEOUT_MS,
    skipLlmAt: SKIP_LLM_AT,
    now: () => new Date(),
  };
}

export const extractRoute = createExtractRoute(defaultExtractDeps());
