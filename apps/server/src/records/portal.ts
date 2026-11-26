import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { RegistrationRecord, SyncResponse } from "@apniboli/core";

export interface StoredRecord {
  readonly record: RegistrationRecord;
  readonly portalRef: string;
  readonly savedAt: string;
}

type RecordFile = Record<string, StoredRecord>;

export function dataDir(): string {
  return process.env.PORTAL_DATA_DIR ?? resolve(import.meta.dirname, "../../.data");
}

function dataFile(): string {
  return join(dataDir(), "records.json");
}

export function portalRefFor(recordId: string): string {
  const digest = createHash("sha256").update(recordId).digest("hex").slice(0, 8).toUpperCase();
  return `RCH-UP-${digest}`;
}

async function readAll(): Promise<RecordFile> {
  try {
    return JSON.parse(await readFile(dataFile(), "utf8")) as RecordFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

async function writeAll(records: RecordFile): Promise<void> {
  const dir = dataDir();
  await mkdir(dir, { recursive: true });
  const target = dataFile();
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, `${JSON.stringify(records, null, 2)}\n`, "utf8");
  await rename(temp, target);
}

let chain: Promise<unknown> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.catch(() => undefined);
  return run;
}

export function submitRecord(record: RegistrationRecord): Promise<SyncResponse> {
  return serialized(async () => {
    const records = await readAll();
    const existing = records[record.id];
    if (existing && record.revision < existing.record.revision) {
      return { status: "stale", recordId: record.id, serverRevision: existing.record.revision };
    }
    const portalRef = portalRefFor(record.id);
    if (!existing || record.revision > existing.record.revision) {
      records[record.id] = { record, portalRef, savedAt: new Date().toISOString() };
      await writeAll(records);
    }
    return { status: "saved", recordId: record.id, portalRef, revision: record.revision };
  });
}

export function listRecords(): Promise<StoredRecord[]> {
  return serialized(async () => Object.values(await readAll()));
}
