import { z } from "zod";
import { FIELDS, type ExtractRequest, type FieldId } from "@apniboli/core";

export const FIELD_IDS = FIELDS.map((f) => f.id) as [FieldId, ...FieldId[]];

export const fieldIdSchema = z.enum(FIELD_IDS);

export const fieldValueSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), value: z.string().max(200) }),
  z.object({ kind: z.literal("number"), value: z.number().finite() }),
  z.object({ kind: z.literal("phone"), value: z.string().max(20) }),
  z.object({ kind: z.literal("date"), value: z.string().max(20) }),
  z.object({ kind: z.literal("yes_no"), value: z.boolean() }),
  z.object({ kind: z.literal("choice"), value: z.string().max(50) }),
  z.object({ kind: z.literal("multi_choice"), value: z.array(z.string().max(50)).max(20) }),
]);

export const extractRequestSchema = z.object({
  sessionId: z.string().min(1).max(200),
  activeField: fieldIdSchema,
  awaiting: z.enum(["answer", "confirm"]),
  transcript: z.string().max(2000),
  answered: z.partialRecord(fieldIdSchema, fieldValueSchema),
  recentTurns: z.array(z.object({ role: z.enum(["agent", "speaker"]), text: z.string().max(2000) })).max(50),
});

export function parseExtractRequest(body: unknown): { ok: true; request: ExtractRequest } | { ok: false; issues: string[] } {
  const parsed = extractRequestSchema.safeParse(body);
  if (parsed.success) return { ok: true, request: parsed.data };
  return { ok: false, issues: parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`) };
}
