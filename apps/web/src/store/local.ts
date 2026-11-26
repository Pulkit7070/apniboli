import { Dexie, type EntityTable } from "dexie";
import { engine, type FormState, type LocalStore, type RegistrationRecord, type TurnContext } from "@apniboli/core";

export interface SessionRow {
  readonly sessionId: string;
  readonly state: FormState;
  readonly open: 0 | 1;
  readonly touched: number;
}

export interface TurnRow {
  readonly seq?: number;
  readonly sessionId: string;
  readonly role: TurnContext["role"];
  readonly text: string;
  readonly at: string;
}

export interface OutboxEntry {
  readonly id: string;
  readonly record: RegistrationRecord;
  readonly attempts: number;
  readonly nextAttemptAt: number;
  readonly lastError: string | null;
}

export interface OfflineStore extends LocalStore {
  listCompletedRegistrations(): Promise<RegistrationRecord[]>;
  listTurns(sessionId: string): Promise<TurnRow[]>;
  listOutbox(): Promise<OutboxEntry[]>;
  markAttemptFailed(id: string, revision: number, nextAttemptAt: number, error: string): Promise<void>;
  removeFromOutbox(id: string, revision: number): Promise<boolean>;
  onOutboxChange(listener: () => void): () => void;
  close(): void;
}

export interface LocalStoreOptions {
  readonly name?: string;
  readonly indexedDB?: IDBFactory;
  readonly IDBKeyRange?: typeof IDBKeyRange;
  readonly now?: () => number;
}

type Db = Dexie & {
  sessions: EntityTable<SessionRow, "sessionId">;
  turns: EntityTable<TurnRow, "seq">;
  outbox: EntityTable<OutboxEntry, "id">;
};

export function createLocalStore(options: LocalStoreOptions = {}): OfflineStore {
  const now = options.now ?? Date.now;
  const db = new Dexie(options.name ?? "apniboli", {
    chromeTransactionDurability: "strict",
    ...(options.indexedDB ? { indexedDB: options.indexedDB } : {}),
    ...(options.IDBKeyRange ? { IDBKeyRange: options.IDBKeyRange } : {}),
  }) as Db;
  db.version(1).stores({
    sessions: "sessionId, open, touched",
    turns: "++seq, sessionId",
    outbox: "id, nextAttemptAt",
  });

  let lastTouched = 0;
  const touch = () => {
    lastTouched = Math.max(now(), lastTouched + 1);
    return lastTouched;
  };
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    async saveState(state) {
      await db.transaction("rw", db.sessions, async () => {
        const existing = await db.sessions.get(state.sessionId);
        if (existing && existing.state.revision > state.revision) return;
        await db.sessions.put({
          sessionId: state.sessionId,
          state,
          open: existing?.open === 0 ? 0 : 1,
          touched: touch(),
        });
      });
    },

    async loadOpenSession() {
      const open = await db.sessions.where("open").equals(1).sortBy("touched");
      return open.at(-1)?.state ?? null;
    },

    async appendTurn(sessionId, turn) {
      await db.transaction("rw", db.turns, async () => {
        await db.turns.add({ sessionId, role: turn.role, text: turn.text, at: turn.at });
      });
    },

    async enqueueRecord(record) {
      const changed = await db.transaction("rw", db.outbox, async () => {
        const existing = await db.outbox.get(record.id);
        if (existing && existing.record.revision >= record.revision) return false;
        await db.outbox.put({ id: record.id, record, attempts: 0, nextAttemptAt: now(), lastError: null });
        return true;
      });
      if (changed) notify();
    },

    async closeSession(sessionId) {
      await db.transaction("rw", db.sessions, async () => {
        const existing = await db.sessions.get(sessionId);
        if (existing) await db.sessions.put({ ...existing, open: 0, touched: touch() });
      });
    },

    async listCompletedRegistrations() {
      const closed = await db.sessions.where("open").equals(0).sortBy("touched");
      return closed.reverse()
        .filter(({ state }) => engine.isComplete(state))
        .map(({ state, touched }) => engine.toRecord(state, new Date(touched).toISOString()));
    },

    listTurns(sessionId) {
      return db.turns.where("sessionId").equals(sessionId).sortBy("seq");
    },

    listOutbox() {
      return db.outbox.orderBy("nextAttemptAt").toArray();
    },

    async markAttemptFailed(id, revision, nextAttemptAt, error) {
      await db.transaction("rw", db.outbox, async () => {
        const existing = await db.outbox.get(id);
        if (!existing || existing.record.revision !== revision) return;
        await db.outbox.put({ ...existing, attempts: existing.attempts + 1, nextAttemptAt, lastError: error });
      });
    },

    async removeFromOutbox(id, revision) {
      return db.transaction("rw", db.outbox, async () => {
        const existing = await db.outbox.get(id);
        if (!existing || existing.record.revision !== revision) return false;
        await db.outbox.delete(id);
        return true;
      });
    },

    onOutboxChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    close() {
      db.close();
    },
  };
}
