import { API, type SyncQueue, type SyncResponse, type SyncStatus } from "@apniboli/core";
import type { OfflineStore, OutboxEntry } from "./local";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface SyncQueueOptions {
  readonly fetch?: FetchLike;
  readonly baseUrl?: string;
  readonly baseDelayMs?: number;
  readonly maxDelayMs?: number;
  readonly random?: () => number;
  readonly now?: () => number;
  readonly isOnline?: () => boolean;
  readonly events?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
}

export function backoffDelay(attempts: number, baseDelayMs: number, maxDelayMs: number, random: () => number): number {
  const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.max(0, attempts - 1));
  return Math.round(ceiling / 2 + (ceiling / 2) * random());
}

function isSyncResponse(value: unknown): value is SyncResponse {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.recordId !== "string") return false;
  if (v.status === "saved") return typeof v.portalRef === "string" && typeof v.revision === "number";
  if (v.status === "stale") return typeof v.serverRevision === "number";
  return false;
}

type Outcome =
  | { readonly kind: "saved"; readonly portalRef: string }
  | { readonly kind: "stale" }
  | { readonly kind: "failed"; readonly message: string; readonly network: boolean };

export function createSyncQueue(store: OfflineStore, options: SyncQueueOptions = {}): SyncQueue {
  const doFetch: FetchLike = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const baseUrl = options.baseUrl ?? "";
  const baseDelayMs = options.baseDelayMs ?? 1000;
  const maxDelayMs = options.maxDelayMs ?? 60_000;
  const random = options.random ?? Math.random;
  const now = options.now ?? Date.now;
  const isOnline = options.isOnline ?? (() => globalThis.navigator?.onLine ?? true);
  const events = options.events ?? (typeof globalThis.addEventListener === "function" ? globalThis : undefined);

  const listeners = new Set<(status: SyncStatus) => void>();
  let status: SyncStatus = { kind: "idle", pending: 0 };
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribeStore: (() => void) | undefined;
  let inflight: Promise<void> | undefined;
  let rerun: { force: boolean } | undefined;

  const emit = (next: SyncStatus) => {
    status = next;
    for (const listener of listeners) listener(next);
  };

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const schedule = (entries: readonly OutboxEntry[]) => {
    clearTimer();
    if (!running || entries.length === 0) return;
    const due = Math.min(...entries.map((e) => e.nextAttemptAt));
    timer = setTimeout(() => {
      timer = undefined;
      void flush(false);
    }, Math.max(0, due - now()));
  };

  const upload = async (entry: OutboxEntry): Promise<Outcome> => {
    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${API.records}/${encodeURIComponent(entry.id)}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(entry.record),
      });
    } catch (error) {
      return { kind: "failed", message: error instanceof Error ? error.message : String(error), network: true };
    }
    const body: unknown = await response.json().catch(() => null);
    if (isSyncResponse(body) && body.recordId === entry.id) {
      return body.status === "saved" ? { kind: "saved", portalRef: body.portalRef } : { kind: "stale" };
    }
    const detail = typeof body === "object" && body !== null && "error" in body ? String(body.error) : response.statusText;
    return { kind: "failed", message: `upload failed with ${response.status}: ${detail}`, network: false };
  };

  const runFlush = async (force: boolean): Promise<void> => {
    let entries = await store.listOutbox();
    if (entries.length === 0) {
      if (status.kind !== "saved") emit({ kind: "idle", pending: 0 });
      return;
    }
    if (!isOnline()) {
      emit({ kind: "offline", pending: entries.length });
      return;
    }
    const due = force ? entries : entries.filter((e) => e.nextAttemptAt <= now());
    if (due.length === 0) {
      emit({ ...status, pending: entries.length });
      schedule(entries);
      return;
    }
    let failure: { message: string; network: boolean } | undefined;
    let saved: { recordId: string; portalRef: string } | undefined;
    for (const entry of due) {
      emit({ kind: "syncing", pending: entries.length });
      const outcome = await upload(entry);
      if (outcome.kind === "failed") {
        failure = outcome;
        const delay = backoffDelay(entry.attempts + 1, baseDelayMs, maxDelayMs, random);
        await store.markAttemptFailed(entry.id, entry.record.revision, now() + delay, outcome.message);
        continue;
      }
      await store.removeFromOutbox(entry.id, entry.record.revision);
      entries = await store.listOutbox();
      if (outcome.kind === "saved") {
        saved = { recordId: entry.id, portalRef: outcome.portalRef };
        emit({ kind: "saved", recordId: entry.id, portalRef: outcome.portalRef, pending: entries.length });
      }
    }
    entries = await store.listOutbox();
    if (failure) {
      emit(
        failure.network || !isOnline()
          ? { kind: "offline", pending: entries.length }
          : { kind: "error", message: failure.message, pending: entries.length },
      );
    } else if (saved && entries.length > 0) {
      emit({ kind: "saved", ...saved, pending: entries.length });
    } else if (!saved && status.kind !== "saved") {
      emit({ kind: "idle", pending: entries.length });
    }
    schedule(entries);
  };

  const flush = (force: boolean): Promise<void> => {
    if (inflight) {
      rerun = { force: force || (rerun?.force ?? false) };
      return inflight;
    }
    inflight = (async () => {
      try {
        let next: { force: boolean } | undefined = { force };
        while (next) {
          rerun = undefined;
          try {
            await runFlush(next.force);
          } catch (error) {
            emit({ kind: "error", message: error instanceof Error ? error.message : String(error), pending: status.pending });
          }
          next = rerun;
        }
      } finally {
        inflight = undefined;
      }
    })();
    return inflight;
  };

  const onOnline = () => void flush(true);
  const onOffline = () => {
    void store.listOutbox().then((entries) => emit({ kind: "offline", pending: entries.length }));
  };

  return {
    start() {
      if (running) return;
      running = true;
      events?.addEventListener("online", onOnline);
      events?.addEventListener("offline", onOffline);
      unsubscribeStore = store.onOutboxChange(() => void flush(false));
      void flush(false);
    },

    stop() {
      running = false;
      clearTimer();
      events?.removeEventListener("online", onOnline);
      events?.removeEventListener("offline", onOffline);
      unsubscribeStore?.();
      unsubscribeStore = undefined;
    },

    flushNow() {
      return flush(true);
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(status);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
