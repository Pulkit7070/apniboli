import { createHash } from "node:crypto";

export default function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");

  const { action, id } = request.query;
  if (action === "health" && request.method === "GET") {
    return response.json({ ok: true });
  }
  if (action === "tts" && request.method === "POST") {
    return response.status(204).end();
  }
  if ((action === "stt" || action === "extract") && request.method === "POST") {
    return response.status(503).json({ error: "Use the on-device provider" });
  }
  if (action === "record" && request.method === "PUT") {
    const record = request.body;
    if (typeof id !== "string" || !id || id.length > 128 || record?.id !== id ||
      !Number.isSafeInteger(record.revision) || record.revision < 0) {
      return response.status(400).json({ error: "Invalid record reference" });
    }
    const digest = createHash("sha256").update(id).digest("hex").slice(0, 8).toUpperCase();
    return response.json({
      status: "saved",
      recordId: id,
      revision: record.revision,
      portalRef: `RCH-UP-${digest}`,
    });
  }
  return response.status(404).json({ error: "Not found" });
}
