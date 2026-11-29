import { useEffect, useState, type FormEvent } from "react";
import { cloud, forgetLocalAccountData, lastSync, pullAll, readProfile, saveProfile, syncStatus, type Session } from "./cloud";

const auth = cloud?.auth ?? null;

function friendly(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match. Check them, or create an account.";
  if (/already registered|already exists/i.test(message)) return "An account with this email already exists. Sign in instead.";
  if (/password/i.test(message) && /least|short|weak/i.test(message)) return "Use a password of at least 8 characters.";
  if (/rate limit|too many/i.test(message)) return "Too many tries. Wait a minute and try again.";
  if (/fetch|network/i.test(message)) return "No connection. Accounts need internet; your work stays on this phone meanwhile.";
  return message;
}

export function Account({ session, loading }: { session: Session | null; loading: boolean }) {
  const [mode, setMode] = useState<"create" | "signin">("create");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(readProfile);
  const [status, setStatus] = useState(syncStatus);
  const [synced, setSynced] = useState(lastSync);

  useEffect(() => {
    const onSync = (e: Event) => { setStatus((e as CustomEvent).detail); setSynced(lastSync()); };
    const onData = () => { setProfile(readProfile()); setSynced(lastSync()); };
    window.addEventListener("apniboli-sync", onSync);
    window.addEventListener("apniboli-synced", onData);
    return () => { window.removeEventListener("apniboli-sync", onSync); window.removeEventListener("apniboli-synced", onData); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const block = String(form.get("block") ?? "").trim();
    setError("");
    setNotice("");
    if (mode === "create" && !name) { setError("Add your name so your supervisor knows whose work this is."); return; }
    if (password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    setBusy(true);
    try {
      if (mode === "create") {
        const { data, error: failure } = await auth.signUp({ email, password, options: { data: { name, block } } });
        if (failure) throw failure;
        if (!data.session) throw new Error("Account created, but sign-in did not start. Try signing in.");
        saveProfile({ name, block, phone: "" });
        await pullAll();
        setNotice(`Welcome, ${name}. Your forms and saved people now sync to your account.`);
      } else {
        const { error: failure } = await auth.signInWithPassword({ email, password });
        if (failure) throw failure;
        await pullAll();
        setNotice("Signed in. Your work from other phones is here now.");
      }
    } catch (e) {
      setError(friendly(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!auth || busy) return;
    setBusy(true);
    setError("");
    try {
      if (navigator.onLine) await pullAll();
      const { error: failure } = await auth.signOut({ scope: "local" });
      if (failure) throw failure;
      forgetLocalAccountData();
      setNotice("Signed out. Your work is saved in your account and removed from this phone.");
    } catch {
      setError("Could not sign out. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function syncNow() {
    setBusy(true);
    setError("");
    const ok = await pullAll();
    setBusy(false);
    if (!ok) setError(navigator.onLine ? "Sync failed. Try again in a moment." : "No connection. It will sync when you're back online.");
  }

  const name = profile?.name || (session?.user.user_metadata?.name as string | undefined) || "";
  return (
    <div className="field-page">
      <header className="field-heading">
        <h1>Account</h1>
        <p>Your forms, saved people and submissions follow you to any phone. Without an account, everything stays on this phone.</p>
      </header>
      <section className="ws-card account-card">
        {!auth ? <p>Accounts are not set up on this build. You can still use the sample workspace on this phone.</p> :
          loading ? <p role="status">Checking your account…</p> :
          session ? (
            <div className="account-signed">
              <div className="account-who">
                <span className="desk-avatar">{(name || session.user.email || "?").slice(0, 2).toUpperCase()}</span>
                <div><strong>{name || "Field worker"}</strong><small>{session.user.email}{profile?.block ? ` · ${profile.block}` : ""}</small></div>
              </div>
              <p className="account-sync" data-status={status}>
                {status === "syncing" ? "Syncing…" : status === "offline" ? "Offline. Changes sync when you're back online." : status === "error" ? "Last sync failed. Try Sync now." : synced ? `Synced ${new Date(synced).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "Not synced yet"}
              </p>
              <form className="account-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); saveProfile({ name: String(f.get("name") ?? "").trim(), block: String(f.get("block") ?? "").trim(), phone: String(f.get("phone") ?? "").trim() }); setNotice("Profile saved."); }}>
                <label>Your name<input name="name" defaultValue={name} required /></label>
                <label>Block or area<input name="block" defaultValue={profile?.block ?? ""} placeholder="e.g. Barabanki" /></label>
                <label>Your mobile<input name="phone" inputMode="tel" defaultValue={profile?.phone ?? ""} /></label>
                <div className="account-actions">
                  <button type="submit" className="ws-button">Save profile</button>
                  <button type="button" className="ws-button" disabled={busy} onClick={() => void syncNow()}>Sync now</button>
                  <button type="button" className="ws-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
                </div>
              </form>
            </div>
          ) : (
            <>
              <div className="ws-segmented" role="group" aria-label="Account">
                <button type="button" className="ws-button" aria-pressed={mode === "create"} onClick={() => { setMode("create"); setError(""); }}>Create account</button>
                <button type="button" className="ws-button" aria-pressed={mode === "signin"} onClick={() => { setMode("signin"); setError(""); }}>Sign in</button>
              </div>
              <form className="account-form" onSubmit={submit}>
                {mode === "create" ? <label>Your name<input name="name" required autoComplete="name" /></label> : null}
                {mode === "create" ? <label>Block or area<input name="block" placeholder="e.g. Barabanki" /></label> : null}
                <label>Email<input type="email" name="email" required autoComplete="email" /></label>
                <label>Password<input type="password" name="password" required minLength={8} autoComplete={mode === "create" ? "new-password" : "current-password"} /></label>
                <div className="account-actions"><button type="submit" className="desk-shimmer" disabled={busy}>{busy ? "Please wait…" : mode === "create" ? "Create account" : "Sign in"}</button></div>
              </form>
            </>
          )}
        {error ? <p role="alert" className="forms-error">{error}</p> : null}
        <p role="status" className="forms-notice">{notice}</p>
      </section>
    </div>
  );
}

export function useAccount() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(auth));
  useEffect(() => {
    if (!auth) return;
    let first = true;
    const { data } = auth.onAuthStateChange((event, current) => {
      setSession(current);
      setLoading(false);
      if (current && (first || event === "SIGNED_IN") && event !== "SIGNED_OUT") void pullAll();
      first = false;
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, loading };
}
