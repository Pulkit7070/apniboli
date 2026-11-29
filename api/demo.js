import { createHash } from "node:crypto";

const allowed = (u) => u.protocol === "https:" && (u.hostname === "forms.gle" || (u.hostname === "docs.google.com" && u.pathname.startsWith("/forms/")));

function loadData(html) {
  const start = html.indexOf("FB_PUBLIC_LOAD_DATA_");
  const open = start < 0 ? -1 : html.indexOf("[", start);
  const end = open < 0 ? -1 : html.indexOf(";</script>", open);
  if (end < 0) return null;
  try {
    const data = JSON.parse(html.slice(open, end));
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function googleForm(link) {
  let current;
  try {
    current = new URL(String(link ?? "").trim());
  } catch {
    return [400, { error: "That is not a valid link." }];
  }
  const editor = current.pathname.match(/^\/forms\/d\/([A-Za-z0-9_-]{20,})\/edit/);
  if (editor && current.hostname === "docs.google.com") current = new URL(`https://docs.google.com/forms/d/${editor[1]}/viewform`);
  if (!allowed(current)) return [400, { error: "Paste a Google Forms link (docs.google.com/forms or forms.gle)." }];
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetch(current.href, { redirect: "manual", headers: { "accept-language": "en-IN,en;q=0.9", "user-agent": "Mozilla/5.0 (compatible; ApniBoli/1.0)" } });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (!allowed(next)) return [422, { error: "This form asks people to sign in, so Apni Boli cannot read it. Make it public and try again." }];
      current = next;
      continue;
    }
    if (!response.ok) return [502, { error: `Google Forms answered ${response.status}.` }];
    const data = loadData(await response.text());
    if (!data) return [422, { error: "No questions were found. The form may be closed or need sign-in." }];
    const match = current.pathname.match(/^\/forms\/d\/e\/([A-Za-z0-9_-]+)\//);
    if (!match) return [422, { error: "Open the form's public link, not the editor link." }];
    return [200, { url: `https://docs.google.com/forms/d/e/${match[1]}/viewform`, data }];
  }
  return [502, { error: "Too many redirects." }];
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");

  const { action, id } = request.query;
  if (action === "health" && request.method === "GET") {
    return response.json({ ok: true });
  }
  if (action === "gform" && request.method === "GET") {
    const [status, body] = await googleForm(request.query.url);
    return response.status(status).json(body);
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
