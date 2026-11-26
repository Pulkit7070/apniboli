import type { Extractor, Transcriber } from "@apniboli/core";

export type Route = "online" | "offline";

export interface FallbackOptions<T> {
  readonly online: T;
  readonly offline: () => T;
  readonly isOnline: () => boolean;
  readonly onRoute?: (route: Route, error?: unknown) => void;
}

function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

async function preferOnline<T, R>(options: FallbackOptions<T>, offline: () => T, call: (impl: T) => Promise<R>): Promise<R> {
  let failure: unknown;
  if (options.isOnline()) {
    try {
      const result = await call(options.online);
      options.onRoute?.("online");
      return result;
    } catch (error) {
      failure = error;
    }
  }
  const result = await call(offline());
  options.onRoute?.("offline", failure);
  return result;
}

export function createFallbackTranscriber(options: FallbackOptions<Transcriber>): Transcriber {
  const offline = lazy(options.offline);
  return {
    name: `${options.online.name}+offline`,
    transcribe: (audio, sampleRate) => preferOnline(options, offline, (impl) => impl.transcribe(audio, sampleRate)),
  };
}

export function createFallbackExtractor(options: FallbackOptions<Extractor>): Extractor {
  const offline = lazy(options.offline);
  return {
    name: `${options.online.name}+offline`,
    extract: (request) => preferOnline(options, offline, (impl) => impl.extract(request)),
  };
}
