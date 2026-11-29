import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

function make(): SupabaseClient | null {
  if (!url || !key) return null;
  try {
    return createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  } catch {
    return null;
  }
}

export const cloud = make();

export type Kind = "profile" | "form" | "person" | "entry" | "submission";
export type Profile = { name: string; block: string; phone: string };
type Item = Record<string, unknown> & { id: string };

const KEYS: Record<Exclude<Kind, "profile">, string> = {
  form: "apniboli.forms.v1",
  person: "apniboli.people.v1",
  entry: "apniboli.formEntries.v1",
  submission: "apniboli.gformQueue.v1",
};
const PROFILE_KEY = "apniboli.profile.v1";
const SYNC_KEY = "apniboli.lastSync.v1";
const KNOWN_KEY = "apniboli.syncKnown.v1";

function known(): Record<string, string[]> {
  try {
    const value = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function setKnown(kind: string, ids: string[]) {
  localStorage.setItem(KNOWN_KEY, JSON.stringify({ ...known(), [kind]: ids }));
}

export const kindForKey = (storageKey: string): Kind | null => (Object.entries(KEYS).find(([, k]) => k === storageKey)?.[0] as Kind | undefined) ?? null;

function readList(kind: Exclude<Kind, "profile">): Item[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEYS[kind]) ?? "[]");
    return Array.isArray(value) ? value.filter((v) => v && typeof v.id === "string") : [];
  } catch {
    return [];
  }
}

export function readProfile(): Profile | null {
  try {
    const value = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
    return value && typeof value.name === "string" ? value : null;
  } catch {
    return null;
  }
}

export function lastSync(): string | null {
  try {
    return localStorage.getItem(SYNC_KEY);
  } catch {
    return null;
  }
}

const stamp = (item: Item) => String(item.updatedAt ?? item.sentAt ?? item.savedAt ?? item.createdAt ?? "");

let pulledFor: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const dirty = new Set<Kind>();
let status: "idle" | "syncing" | "synced" | "offline" | "error" = "idle";

function announce(next: typeof status) {
  status = next;
  window.dispatchEvent(new CustomEvent("apniboli-sync", { detail: status }));
}
export const syncStatus = () => status;

async function userId(): Promise<string | null> {
  if (!cloud) return null;
  const { data } = await cloud.auth.getSession();
  return data.session?.user.id ?? null;
}

let inflight: Promise<boolean> | null = null;
export function pullAll(): Promise<boolean> {
  inflight ??= pullOnce().finally(() => { inflight = null; });
  return inflight;
}

async function pullOnce(): Promise<boolean> {
  const uid = await userId();
  if (!cloud || !uid) return false;
  if (!navigator.onLine) { announce("offline"); return false; }
  announce("syncing");
  const { data, error } = await cloud.from("worker_data").select("kind,item_id,data,updated_at");
  if (error || !data) { announce("error"); return false; }
  for (const kind of Object.keys(KEYS) as Exclude<Kind, "profile">[]) {
    const local = new Map(readList(kind).map((i) => [i.id, i]));
    const wasKnown = new Set(known()[kind] ?? []);
    for (const row of data.filter((r) => r.kind === kind)) {
      const remote = { ...(row.data as Item), id: row.item_id } as Item;
      const mine = local.get(row.item_id);
      if (remote.deleted) {
        if (mine && stamp(mine) <= stamp(remote)) local.delete(row.item_id);
        continue;
      }
      if (!mine || stamp(remote) >= stamp(mine)) local.set(row.item_id, remote);
    }
    for (const id of wasKnown) {
      if (!local.has(id)) continue;
      const row = data.find((r) => r.kind === kind && r.item_id === id);
      if (!row) local.delete(id);
    }
    localStorage.setItem(KEYS[kind], JSON.stringify([...local.values()].sort((a, b) => stamp(b).localeCompare(stamp(a)))));
  }
  const profile = data.find((r) => r.kind === "profile");
  if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile.data));
  pulledFor = uid;
  window.dispatchEvent(new Event("apniboli-synced"));
  await pushNow(["form", "person", "entry", "submission", ...(readProfile() ? (["profile"] as Kind[]) : [])]);
  return true;
}

async function pushNow(kinds: Kind[]) {
  const uid = await userId();
  if (!cloud || !uid || pulledFor !== uid) return;
  if (!navigator.onLine) { kinds.forEach((k) => dirty.add(k)); announce("offline"); return; }
  announce("syncing");
  try {
    for (const kind of kinds) {
      if (kind === "profile") {
        const profile = readProfile();
        if (profile) {
          const { error } = await cloud.from("worker_data").upsert({ user_id: uid, kind, item_id: "me", data: profile, updated_at: new Date().toISOString() });
          if (error) throw error;
        }
        continue;
      }
      const items = readList(kind);
      const ids = new Set(items.map((i) => i.id));
      const now = new Date().toISOString();
      const removed = (known()[kind] ?? []).filter((id) => !ids.has(id));
      const rows = [
        ...items.map((i) => ({ user_id: uid, kind, item_id: i.id, data: i, updated_at: now })),
        ...removed.map((id) => ({ user_id: uid, kind, item_id: id, data: { id, deleted: true, updatedAt: now }, updated_at: now })),
      ];
      if (rows.length) {
        const { error } = await cloud.from("worker_data").upsert(rows);
        if (error) throw error;
      }
      setKnown(kind, [...ids]);
    }
    localStorage.setItem(SYNC_KEY, new Date().toISOString());
    announce("synced");
  } catch {
    kinds.forEach((k) => dirty.add(k));
    announce("error");
  }
}

export function schedulePush(kind: Kind) {
  dirty.add(kind);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const kinds = [...dirty];
    dirty.clear();
    void pushNow(kinds);
  }, 800);
}

export function flushPending() {
  if (dirty.size) schedulePush([...dirty][0] as Kind);
}

export function saveProfile(profile: Profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  window.dispatchEvent(new Event("apniboli-synced"));
  schedulePush("profile");
}

export function forgetLocalAccountData() {
  for (const k of [...Object.values(KEYS), PROFILE_KEY, SYNC_KEY, KNOWN_KEY]) localStorage.removeItem(k);
  pulledFor = null;
  window.dispatchEvent(new Event("apniboli-synced"));
}

export type { Session };
