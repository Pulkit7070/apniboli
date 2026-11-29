import { schedulePush } from "./cloud";

export type QueuedForm = { id: string; formName: string; person: string; url: string; createdAt: string; status: "waiting" | "sent" | "failed"; error?: string; sentAt?: string };

const KEY = "apniboli.gformQueue.v1";

export function loadQueue(): QueuedForm[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function save(queue: QueuedForm[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue.slice(0, 100)));
    window.dispatchEvent(new Event("apniboli-queue"));
    schedulePush("submission");
    return true;
  } catch {
    return false;
  }
}

export function enqueue(item: Omit<QueuedForm, "id" | "createdAt" | "status">): QueuedForm | null {
  const entry: QueuedForm = { ...item, id: `gq-${Date.now().toString(36)}`, createdAt: new Date().toISOString(), status: "waiting" };
  return save([entry, ...loadQueue()]) ? entry : null;
}

export async function submitOne(url: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/gsubmit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
    const body = await response.json().catch(() => ({}));
    return response.ok ? { ok: true } : { ok: false, error: typeof body.error === "string" ? body.error : `Submit failed (${response.status}).` };
  } catch {
    return { ok: false, error: "No connection. It will be sent when you are back online." };
  }
}

let flushing = false;
export async function flushQueue(): Promise<number> {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of loadQueue().filter((q) => q.status === "waiting")) {
      const result = await submitOne(item.url);
      if (!result.ok && /No connection/.test(result.error)) break;
      save(loadQueue().map((q) => (q.id === item.id ? (result.ok ? { ...q, status: "sent", sentAt: new Date().toISOString() } : { ...q, status: "failed", error: result.error }) : q)));
      if (result.ok) sent++;
    }
  } finally {
    flushing = false;
  }
  return sent;
}

export function recordSent(item: Omit<QueuedForm, "id" | "createdAt" | "status">) {
  const at = new Date().toISOString();
  return save([{ ...item, id: `gq-${Date.now().toString(36)}`, createdAt: at, status: "sent", sentAt: at }, ...loadQueue()]);
}
