import { describe, expect, it } from "vitest";
import type { ExtractRequest, ExtractionResult } from "@apniboli/core";
import { app } from "../app";
import { toExtractionResult, type LlmExtractor } from "./llm";
import { createExtractRoute } from "./route";
import type { ExtractDeps } from "./pipeline";

const NOW = new Date("2026-11-26T06:30:00Z");

const body = (transcript: string, activeField: ExtractRequest["activeField"] = "age", awaiting: ExtractRequest["awaiting"] = "answer"): ExtractRequest => ({
  sessionId: "s1",
  activeField,
  awaiting,
  transcript,
  answered: {},
  recentTurns: [{ role: "agent", text: "आपकी उम्र कितनी है?" }],
});

function routeWith(llm: LlmExtractor | null, timeoutMs = 2500) {
  const calls: ExtractRequest[] = [];
  const signals: AbortSignal[] = [];
  const wrapped: LlmExtractor | null = llm && {
    name: llm.name,
    extract: (request, now, signal) => {
      calls.push(request);
      signals.push(signal);
      return llm.extract(request, now, signal);
    },
  };
  const deps: ExtractDeps = { llm: wrapped, timeoutMs, skipLlmAt: 0.8, now: () => NOW };
  const route = createExtractRoute(deps);
  const post = (payload: unknown) =>
    route.request("/extract", { method: "POST", headers: { "content-type": "application/json" }, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
  return { post, calls, signals };
}

const llmSaying = (result: ExtractionResult): LlmExtractor => ({ name: "fixed", extract: async () => result });

describe("POST /extract", () => {
  it("rejects a body that is not JSON", async () => {
    const res = await routeWith(null).post("{not json");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "body must be JSON" });
  });

  it("rejects a body that is not an ExtractRequest", async () => {
    const res = await routeWith(null).post({ ...body("24"), activeField: "blood_group" });
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string; issues: string[] };
    expect(json.error).toBe("invalid ExtractRequest");
    expect(json.issues[0]).toMatch(/^activeField: /);
  });

  it("answers from rules without calling the LLM when rules are confident", async () => {
    const { post, calls } = routeWith(llmSaying({ intent: "unclear", heard: "x", reason: "should not be used" }));
    const res = await post(body("मेरी उम्र 24 साल है"));
    expect(res.headers.get("x-extractor")).toBe("rules");
    expect(await res.json()).toEqual({ intent: "answer", field: "age", value: { kind: "number", value: 24 }, confidence: 0.85, heard: "मेरी उम्र 24 साल है" });
    expect(calls).toHaveLength(0);
  });

  it("asks the LLM when rules are unsure and returns its result", async () => {
    const llmResult: ExtractionResult = { intent: "answer", field: "age", value: { kind: "number", value: 27 }, confidence: 0.93, heard: "pachchis nahi sattais" };
    const { post, calls } = routeWith(llmSaying(llmResult));
    const res = await post(body("pachchis nahi sattais"));
    expect(res.headers.get("x-extractor")).toBe("llm");
    expect(await res.json()).toEqual(llmResult);
    expect(calls.map((c) => c.transcript)).toEqual(["pachchis nahi sattais"]);
  });

  it("falls back to the rule result when the LLM throws", async () => {
    const { post } = routeWith({ name: "broken", extract: async () => Promise.reject(new Error("groq 500")) });
    const res = await post(body("pachchis nahi sattais"));
    expect(res.headers.get("x-extractor")).toBe("rules_fallback");
    expect(await res.json()).toEqual({ intent: "answer", field: "age", value: { kind: "number", value: 27 }, confidence: 0.65, heard: "pachchis nahi sattais" });
  });

  it("falls back to rules and aborts the call when the LLM is slower than the budget", async () => {
    const { post, signals } = routeWith({ name: "slow", extract: () => new Promise<never>(() => {}) }, 60);
    const started = performance.now();
    const res = await post(body("abhi bachcha ro raha hai"));
    const elapsed = performance.now() - started;
    expect(res.headers.get("x-extractor")).toBe("rules_fallback");
    expect(await res.json()).toEqual({ intent: "unclear", heard: "abhi bachcha ro raha hai", reason: "no number between 13 and 55" });
    expect(elapsed).toBeGreaterThanOrEqual(55);
    expect(elapsed).toBeLessThan(1000);
    expect(signals[0]?.aborted).toBe(true);
  });

  it("uses rules alone when no LLM is configured", async () => {
    const res = await routeWith(null).post(body("pachchis nahi sattais"));
    expect(res.headers.get("x-extractor")).toBe("rules");
    expect(await res.json()).toMatchObject({ intent: "answer", value: { kind: "number", value: 27 }, confidence: 0.65 });
  });

  it("is mounted under /api on the app", async () => {
    const res = await app.request("/api/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body("haan sahi hai", "age", "confirm")) });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-extractor")).toBe("rules");
    expect(await res.json()).toEqual({ intent: "confirm", accepted: true, heard: "haan sahi hai" });
  });
});

describe("toExtractionResult", () => {
  const base = { intent: "answer", field: null, text: null, number: null, boolean: null, choices: null, accepted: null, confidence: 0.9, reason: null };

  it("builds a typed value for the active field", () => {
    expect(toExtractionResult({ ...base, field: "hb_level", number: 10.2 }, body("das point do", "hb_level"), NOW)).toEqual({
      intent: "answer",
      field: "hb_level",
      value: { kind: "number", value: 10.2 },
      confidence: 0.9,
      heard: "das point do",
    });
  });

  it("turns an answer for another field into a correction", () => {
    expect(toExtractionResult({ ...base, field: "age", number: 26 }, body("umar 26 hai", "hb_level"), NOW)).toMatchObject({ intent: "correction", field: "age" });
  });

  it("normalizes phones and multi choice none", () => {
    expect(toExtractionResult({ ...base, field: "phone", text: "+91 94150 12345" }, body("x", "phone"), NOW)).toMatchObject({ value: { kind: "phone", value: "9415012345" } });
    expect(toExtractionResult({ ...base, field: "danger_signs", choices: ["none", "fever"] }, body("x", "danger_signs"), NOW)).toMatchObject({
      value: { kind: "multi_choice", value: ["fever"] },
    });
  });

  it("rejects values the form cannot hold", () => {
    expect(() => toExtractionResult({ ...base, field: "age", number: 9 }, body("nau"), NOW)).toThrow("number 9 outside age range");
    expect(() => toExtractionResult({ ...base, field: "contraception_method", text: "patch" }, body("x", "contraception_method"), NOW)).toThrow(
      "choice patch not an option of contraception_method",
    );
    expect(() => toExtractionResult({ ...base, intent: "confirm" }, body("x"), NOW)).toThrow("confirm without accepted");
    expect(() => toExtractionResult({ ...base, intent: "maybe" }, body("x"), NOW)).toThrow();
    expect(() => toExtractionResult({ ...base, field: "lmp_date", text: "2026-12-01" }, body("x", "lmp_date"), NOW)).toThrow(
      "date 2026-12-01 is outside the last 300 days",
    );
    expect(toExtractionResult({ ...base, field: "lmp_date", text: "2026-09-26" }, body("x", "lmp_date"), NOW)).toMatchObject({
      value: { kind: "date", value: "2026-09-26" },
    });
  });
});
