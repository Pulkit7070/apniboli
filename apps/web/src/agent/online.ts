import { API, type ExtractionResult, type Extractor, type SttResult, type Transcriber } from "@apniboli/core";

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`${url} responded ${status}`);
  }
}

const defaultFetch: Fetch = (input, init) => fetch(input, init);

async function postJson(fetchImpl: Fetch, url: string, body: BodyInit, contentType: string, timeoutMs: number): Promise<unknown> {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": contentType },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new HttpError(response.status, url);
  return response.json();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSttResult(value: unknown): value is SttResult {
  return isRecord(value) && typeof value.text === "string" && typeof value.provider === "string";
}

function isExtractionResult(value: unknown): value is ExtractionResult {
  if (!isRecord(value) || typeof value.heard !== "string") return false;
  switch (value.intent) {
    case "answer":
    case "correction":
      return typeof value.field === "string" && isRecord(value.value) && typeof value.value.kind === "string" && typeof value.confidence === "number";
    case "confirm":
      return typeof value.accepted === "boolean";
    case "repeat_request":
      return true;
    case "unclear":
      return typeof value.reason === "string";
    default:
      return false;
  }
}

export interface OnlineTranscriberOptions {
  readonly encodeWav: (audio: Float32Array, sampleRate: number) => Blob;
  readonly fetch?: Fetch;
  readonly timeoutMs?: number;
}

export function createOnlineTranscriber(options: OnlineTranscriberOptions): Transcriber {
  const fetchImpl = options.fetch ?? defaultFetch;
  const timeoutMs = options.timeoutMs ?? 15000;
  return {
    name: "online-stt",
    async transcribe(audio, sampleRate) {
      const data = await postJson(fetchImpl, API.stt, options.encodeWav(audio, sampleRate), "audio/wav", timeoutMs);
      if (!isSttResult(data)) throw new Error("malformed stt response");
      return data;
    },
  };
}

export interface OnlineExtractorOptions {
  readonly fetch?: Fetch;
  readonly timeoutMs?: number;
}

export function createOnlineExtractor(options: OnlineExtractorOptions = {}): Extractor {
  const fetchImpl = options.fetch ?? defaultFetch;
  const timeoutMs = options.timeoutMs ?? 10000;
  return {
    name: "online-llm",
    async extract(request) {
      const data = await postJson(fetchImpl, API.extract, JSON.stringify(request), "application/json", timeoutMs);
      if (!isExtractionResult(data)) throw new Error("malformed extraction response");
      return data;
    },
  };
}
