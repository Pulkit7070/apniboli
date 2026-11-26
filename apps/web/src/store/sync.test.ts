import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import type { RegistrationRecord, SyncStatus } from "@apniboli/core";
import { app } from "../../../server/src/app";
import { backoffDelay, createLocalStore, createSyncQueue, type FetchLike, type OfflineStore } from "./index";

const calls: string[] = [];
const appFetch: FetchLike = async (url, init) => {
  calls.push(`${init.method} ${url}`);
  return app.request(url, init);
};

function record(id: string, revision: number): RegistrationRecord {
  return {
    id,
    sessionId: `session-${id}`,
    capturedAt: "2026-11-26T09:05:00.000Z",
    revision,
    fields: { full_name: { kind: "text", value: "Sunita Devi" }, age: { kind: "number", value: 24 }, is_pregnant: { kind: "yes_no", value: true } },
  };
}

function waitFor(statuses: SyncStatus[], predicate: (s: SyncStatus) => boolean, timeoutMs = 3000): Promise<SyncStatus> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const hit = statuses.find(predicate);
      if (hit) return resolve(hit);
      if (Date.now() - started > timeoutMs) return reject(new Error(`timed out; saw ${JSON.stringify(statuses)}`));
      setTimeout(tick, 5);
    };
    tick();
  });
}

let dataDir: string;
let stores: OfflineStore[];

function newStore(indexedDB: IDBFactory): OfflineStore {
  const store = createLocalStore({ indexedDB, IDBKeyRange });
  stores.push(store);
  return store;
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "apniboli-portal-"));
  process.env.PORTAL_DATA_DIR = dataDir;
  process.env.PORTAL_LATENCY_MS = "0";
  process.env.PORTAL_FAILURE_RATE = "0";
  calls.length = 0;
  stores = [];
});

afterEach(() => {
  for (const store of stores) store.close();
});

describe("backoffDelay", () => {
  it("doubles per attempt, caps, and jitters within the upper half", () => {
    expect(backoffDelay(1, 1000, 60_000, () => 0)).toBe(500);
    expect(backoffDelay(1, 1000, 60_000, () => 1)).toBe(1000);
    expect(backoffDelay(3, 1000, 60_000, () => 0.5)).toBe(3000);
    expect(backoffDelay(12, 1000, 60_000, () => 0)).toBe(30_000);
  });
});

describe("createSyncQueue against the real server app", () => {
  it("uploads a record and emits saved with the portalRef", async () => {
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, { fetch: appFetch });
    const statuses: SyncStatus[] = [];
    queue.subscribe((s) => statuses.push(s));
    await store.enqueueRecord(record("rec-success", 1));
    await queue.flushNow();
    expect(statuses).toEqual([
      { kind: "idle", pending: 0 },
      { kind: "syncing", pending: 1 },
      { kind: "saved", recordId: "rec-success", portalRef: "RCH-UP-E6166449", pending: 0 },
    ]);
    expect(calls).toEqual(["PUT /api/records/rec-success"]);
    expect(await store.listOutbox()).toEqual([]);
    const listed = (await (await app.request("/api/records")).json()) as { records: { record: RegistrationRecord; portalRef: string }[] };
    expect(listed.records.map((r) => [r.record.id, r.record.revision, r.portalRef])).toEqual([["rec-success", 1, "RCH-UP-E6166449"]]);
    expect((await readdir(dataDir)).sort()).toEqual(["records.json"]);
  });

  it("retries a 503 with backoff and then succeeds", async () => {
    process.env.PORTAL_FAILURE_RATE = "1";
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, { fetch: appFetch, baseDelayMs: 40, random: () => 0 });
    const statuses: SyncStatus[] = [];
    queue.subscribe((s) => statuses.push(s));
    queue.start();
    await store.enqueueRecord(record("rec-retry", 2));
    await waitFor(statuses, (s) => s.kind === "error");
    const [failed] = await store.listOutbox();
    expect([failed?.attempts, failed?.lastError]).toEqual([1, "upload failed with 503: portal unavailable"]);
    expect(statuses.find((s) => s.kind === "error")).toEqual({ kind: "error", message: "upload failed with 503: portal unavailable", pending: 1 });
    process.env.PORTAL_FAILURE_RATE = "0";
    const saved = await waitFor(statuses, (s) => s.kind === "saved");
    queue.stop();
    expect(saved).toEqual({ kind: "saved", recordId: "rec-retry", portalRef: "RCH-UP-817C062F", pending: 0 });
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(await store.listOutbox()).toEqual([]);
  });

  it("survives a page reload in the middle of a retry", async () => {
    process.env.PORTAL_FAILURE_RATE = "1";
    const indexedDB = new IDBFactory();
    const before = newStore(indexedDB);
    const firstQueue = createSyncQueue(before, { fetch: appFetch, baseDelayMs: 60, random: () => 0 });
    await before.enqueueRecord(record("rec-reload", 1));
    await firstQueue.flushNow();
    firstQueue.stop();
    before.close();

    process.env.PORTAL_FAILURE_RATE = "0";
    const after = newStore(indexedDB);
    const [persisted] = await after.listOutbox();
    expect([persisted?.id, persisted?.attempts, persisted?.lastError]).toEqual(["rec-reload", 1, "upload failed with 503: portal unavailable"]);
    const secondQueue = createSyncQueue(after, { fetch: appFetch, baseDelayMs: 60, random: () => 0 });
    const statuses: SyncStatus[] = [];
    secondQueue.subscribe((s) => statuses.push(s));
    secondQueue.start();
    const saved = await waitFor(statuses, (s) => s.kind === "saved");
    secondQueue.stop();
    expect(saved).toEqual({ kind: "saved", recordId: "rec-reload", portalRef: "RCH-UP-F19BB6F7", pending: 0 });
    expect(calls).toEqual(["PUT /api/records/rec-reload", "PUT /api/records/rec-reload"]);
  });

  it("drops an older revision when the portal answers stale", async () => {
    const newer = await app.request("/api/records/rec-stale", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(record("rec-stale", 5)) });
    expect(newer.status).toBe(200);
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, { fetch: appFetch });
    const statuses: SyncStatus[] = [];
    queue.subscribe((s) => statuses.push(s));
    await store.enqueueRecord(record("rec-stale", 3));
    await queue.flushNow();
    expect(await store.listOutbox()).toEqual([]);
    expect(statuses).toEqual([{ kind: "idle", pending: 0 }, { kind: "syncing", pending: 1 }, { kind: "idle", pending: 0 }]);
    const file = JSON.parse(await readFile(join(dataDir, "records.json"), "utf8")) as Record<string, { record: RegistrationRecord }>;
    expect(file["rec-stale"]?.record.revision).toBe(5);
  });

  it("returns the same portalRef when the same record id is sent twice", async () => {
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, { fetch: appFetch });
    const refs: string[] = [];
    queue.subscribe((s) => {
      if (s.kind === "saved") refs.push(s.portalRef);
    });
    await store.enqueueRecord(record("rec-twice", 1));
    await queue.flushNow();
    await store.enqueueRecord(record("rec-twice", 1));
    await queue.flushNow();
    expect(refs).toEqual(["RCH-UP-CDF5A94B", "RCH-UP-CDF5A94B"]);
    expect(calls).toEqual(["PUT /api/records/rec-twice", "PUT /api/records/rec-twice"]);
  });

  it("stays offline without uploading and flushes when the online event fires", async () => {
    let online = false;
    const events = new EventTarget();
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, { fetch: appFetch, events, isOnline: () => online });
    const statuses: SyncStatus[] = [];
    queue.subscribe((s) => statuses.push(s));
    queue.start();
    await store.enqueueRecord(record("rec-offline", 1));
    await waitFor(statuses, (s) => s.kind === "offline" && s.pending === 1);
    expect(calls).toEqual([]);
    online = true;
    events.dispatchEvent(new Event("online"));
    const saved = await waitFor(statuses, (s) => s.kind === "saved");
    queue.stop();
    expect(saved).toEqual({ kind: "saved", recordId: "rec-offline", portalRef: "RCH-UP-C8C490CA", pending: 0 });
  });

  it("treats a thrown fetch as offline and keeps the record for later", async () => {
    const store = newStore(new IDBFactory());
    const queue = createSyncQueue(store, {
      fetch: async () => {
        throw new TypeError("Failed to fetch");
      },
      now: () => 10_000,
      random: () => 0,
    });
    const statuses: SyncStatus[] = [];
    queue.subscribe((s) => statuses.push(s));
    await store.enqueueRecord(record("rec-net", 1));
    await queue.flushNow();
    expect(statuses.at(-1)).toEqual({ kind: "offline", pending: 1 });
    const [entry] = await store.listOutbox();
    expect([entry?.attempts, entry?.nextAttemptAt, entry?.lastError]).toEqual([1, 10_500, "Failed to fetch"]);
  });
});
