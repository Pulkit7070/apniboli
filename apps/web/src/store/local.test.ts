import { describe, expect, it } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import type { FormState, RegistrationRecord } from "@apniboli/core";
import { createLocalStore } from "./index";

function state(sessionId: string, revision: number): FormState {
  return {
    sessionId,
    startedAt: "2026-11-26T09:00:00.000Z",
    answers: { full_name: { value: { kind: "text", value: "Sunita Devi" }, confidence: 0.9, confirmed: true, heard: "सुनीता देवी" } },
    pendingConfirm: null,
    activeField: "age",
    revision,
  };
}

function record(id: string, revision: number): RegistrationRecord {
  return { id, sessionId: "s1", capturedAt: "2026-11-26T09:05:00.000Z", revision, fields: { age: { kind: "number", value: revision } } };
}

describe("createLocalStore", () => {
  it("round trips state and resumes the most recent open session after a reload", async () => {
    const indexedDB = new IDBFactory();
    let clock = 1000;
    const first = createLocalStore({ indexedDB, IDBKeyRange, now: () => clock });
    expect(await first.loadOpenSession()).toBeNull();
    await first.saveState(state("older", 1));
    clock = 2000;
    await first.saveState(state("newer", 4));
    const reloaded = createLocalStore({ indexedDB, IDBKeyRange });
    expect(await reloaded.loadOpenSession()).toEqual(state("newer", 4));
    first.close();
    await reloaded.closeSession("newer");
    expect((await reloaded.loadOpenSession())?.sessionId).toBe("older");
    await reloaded.closeSession("older");
    expect(await reloaded.loadOpenSession()).toBeNull();
    reloaded.close();
  });

  it("makes saved state visible to a fresh connection as soon as saveState resolves", async () => {
    const indexedDB = new IDBFactory();
    const writer = createLocalStore({ indexedDB, IDBKeyRange });
    const reader = createLocalStore({ indexedDB, IDBKeyRange });
    await writer.saveState(state("s1", 7));
    expect((await reader.loadOpenSession())?.revision).toBe(7);
    writer.close();
    reader.close();
  });

  it("ignores an older revision and keeps a closed session closed", async () => {
    const store = createLocalStore({ indexedDB: new IDBFactory(), IDBKeyRange });
    await store.saveState(state("s1", 5));
    await store.saveState(state("s1", 3));
    expect((await store.loadOpenSession())?.revision).toBe(5);
    await store.closeSession("s1");
    await store.saveState(state("s1", 6));
    expect(await store.loadOpenSession()).toBeNull();
    store.close();
  });

  it("appends turns in order", async () => {
    const store = createLocalStore({ indexedDB: new IDBFactory(), IDBKeyRange });
    await store.appendTurn("s1", { role: "agent", text: "नाम बताइए", at: "t1" });
    await store.appendTurn("s2", { role: "agent", text: "other", at: "t1" });
    await store.appendTurn("s1", { role: "speaker", text: "सुनीता", at: "t2" });
    expect((await store.listTurns("s1")).map((t) => [t.role, t.text, t.at])).toEqual([
      ["agent", "नाम बताइए", "t1"],
      ["speaker", "सुनीता", "t2"],
    ]);
    store.close();
  });

  it("enqueues records idempotently by id and keeps the highest revision", async () => {
    const store = createLocalStore({ indexedDB: new IDBFactory(), IDBKeyRange, now: () => 50 });
    let changes = 0;
    store.onOutboxChange(() => changes++);
    await store.enqueueRecord(record("r1", 1));
    await store.enqueueRecord(record("r1", 1));
    await store.enqueueRecord(record("r1", 3));
    await store.enqueueRecord(record("r1", 2));
    await store.enqueueRecord(record("r2", 1));
    const outbox = await store.listOutbox();
    expect(outbox.map((e) => [e.id, e.record.revision, e.attempts, e.nextAttemptAt])).toEqual([
      ["r1", 3, 0, 50],
      ["r2", 1, 0, 50],
    ]);
    expect(changes).toBe(3);
    expect(await store.removeFromOutbox("r1", 2)).toBe(false);
    expect(await store.removeFromOutbox("r1", 3)).toBe(true);
    expect((await store.listOutbox()).map((e) => e.id)).toEqual(["r2"]);
    store.close();
  });
});
