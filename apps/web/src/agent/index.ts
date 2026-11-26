import { engine, ruleExtractor, type SyncQueue } from "@apniboli/core";
import { createOfflineTranscriber, createVoiceIO, encodeWav } from "../audio";
import { createLocalStore, createSyncQueue } from "../store";
import { createTurnController, type TurnController } from "./controller";
import { createFallbackExtractor, createFallbackTranscriber } from "./fallback";
import { createOnlineExtractor, createOnlineTranscriber } from "./online";

export * from "./controller";
export * from "./fallback";
export * from "./online";

export interface AgentRuntime {
  readonly controller: TurnController;
  readonly sync: SyncQueue;
}

export function createLiveRuntime(): AgentRuntime {
  const store = createLocalStore();
  const sync = createSyncQueue(store);
  const isOnline = () => navigator.onLine;
  const controller = createTurnController({
    engine,
    store,
    sync,
    voice: createVoiceIO(),
    transcriber: createFallbackTranscriber({ online: createOnlineTranscriber({ encodeWav }), offline: createOfflineTranscriber, isOnline }),
    extractor: createFallbackExtractor({ online: createOnlineExtractor(), offline: () => ruleExtractor, isOnline }),
    now: () => new Date().toISOString(),
    newId: () => crypto.randomUUID(),
  });
  return { controller, sync };
}
