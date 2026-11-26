import type { LocalStore, SyncQueue } from "@apniboli/core";

export function createLocalStore(): LocalStore {
  throw new Error("local store not implemented");
}

export function createSyncQueue(_store: LocalStore): SyncQueue {
  throw new Error("sync queue not implemented");
}
