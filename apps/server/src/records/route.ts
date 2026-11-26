import { Hono } from "hono";
import { z } from "zod";
import { FIELDS, fieldDef, type FieldId, type RegistrationRecord } from "@apniboli/core";
import { listRecords, submitRecord } from "./portal";

const fieldIds = FIELDS.map((f) => f.id) as [FieldId, ...FieldId[]];

const fieldValue = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), value: z.string() }),
  z.object({ kind: z.literal("number"), value: z.number().finite() }),
  z.object({ kind: z.literal("phone"), value: z.string() }),
  z.object({ kind: z.literal("date"), value: z.string() }),
  z.object({ kind: z.literal("yes_no"), value: z.boolean() }),
  z.object({ kind: z.literal("choice"), value: z.string() }),
  z.object({ kind: z.literal("multi_choice"), value: z.array(z.string()) }),
]);

const registrationRecord = z
  .object({
    id: z.string().min(1),
    sessionId: z.string().min(1),
    capturedAt: z.string().min(1),
    revision: z.number().int().nonnegative(),
    fields: z.partialRecord(z.enum(fieldIds), fieldValue),
  })
  .superRefine((record, ctx) => {
    for (const [id, value] of Object.entries(record.fields)) {
      if (value && fieldDef(id as FieldId).kind !== value.kind) {
        ctx.addIssue({ code: "custom", path: ["fields", id], message: `expected ${fieldDef(id as FieldId).kind}` });
      }
    }
  });

function failureRate(): number {
  const rate = Number(process.env.PORTAL_FAILURE_RATE ?? 0);
  return Number.isFinite(rate) ? Math.min(Math.max(rate, 0), 1) : 0;
}

function latencyMs(): number {
  const ms = Number(process.env.PORTAL_LATENCY_MS ?? 150);
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

export const recordsRoute = new Hono();

recordsRoute.put("/records/:id", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "body must be JSON" }, 400);
  }
  const parsed = registrationRecord.safeParse(body);
  if (!parsed.success) return c.json({ error: "invalid record", issues: parsed.error.issues }, 400);
  const record: RegistrationRecord = parsed.data;
  if (record.id !== c.req.param("id")) return c.json({ error: "path id does not match record id" }, 400);

  const delay = latencyMs();
  if (delay > 0) await new Promise((r) => setTimeout(r, delay));
  if (Math.random() < failureRate()) return c.json({ error: "portal unavailable" }, 503);

  const result = await submitRecord(record);
  return c.json(result, result.status === "stale" ? 409 : 200);
});

recordsRoute.get("/records", async (c) => c.json({ records: await listRecords() }));
