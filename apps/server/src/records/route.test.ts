import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app";

let dataDir: string;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "apniboli-route-"));
  process.env.PORTAL_DATA_DIR = dataDir;
  process.env.PORTAL_LATENCY_MS = "0";
  process.env.PORTAL_FAILURE_RATE = "0";
});

const put = (id: string, body: unknown) =>
  app.request(`/api/records/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const valid = (revision: number) => ({
  id: "r1",
  sessionId: "s1",
  capturedAt: "2026-11-26T09:05:00.000Z",
  revision,
  fields: { full_name: { kind: "text", value: "Sunita Devi" }, danger_signs: { kind: "multi_choice", value: [] } },
});

describe("recordsRoute", () => {
  it("saves, repeats the same portalRef, and reports stale for a lower revision", async () => {
    const first = await put("r1", valid(2));
    expect([first.status, await first.json()]).toEqual([200, { status: "saved", recordId: "r1", portalRef: "RCH-UP-82F3E9C6", revision: 2 }]);
    const again = await put("r1", valid(2));
    expect(await again.json()).toEqual({ status: "saved", recordId: "r1", portalRef: "RCH-UP-82F3E9C6", revision: 2 });
    const stale = await put("r1", valid(1));
    expect([stale.status, await stale.json()]).toEqual([409, { status: "stale", recordId: "r1", serverRevision: 2 }]);
    expect(await readdir(dataDir)).toEqual(["records.json"]);
    const file = JSON.parse(await readFile(join(dataDir, "records.json"), "utf8"));
    expect(Object.keys(file)).toEqual(["r1"]);
    expect(file.r1.record.revision).toBe(2);
  });

  it("rejects bad input at the boundary", async () => {
    expect((await put("r1", { ...valid(1), revision: "one" })).status).toBe(400);
    expect((await put("r1", { ...valid(1), fields: { age: { kind: "text", value: "24" } } })).status).toBe(400);
    expect((await put("r1", { ...valid(1), fields: { shoe_size: { kind: "number", value: 7 } } })).status).toBe(400);
    expect((await put("other", valid(1))).status).toBe(400);
    expect(await readdir(dataDir)).toEqual([]);
  });

  it("fails with 503 when PORTAL_FAILURE_RATE is 1", async () => {
    process.env.PORTAL_FAILURE_RATE = "1";
    const res = await put("r1", valid(1));
    expect([res.status, await res.json()]).toEqual([503, { error: "portal unavailable" }]);
  });
});
