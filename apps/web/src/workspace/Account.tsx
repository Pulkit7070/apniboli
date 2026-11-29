import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
function configuredAuth() {
  if (!url || !key) return null;
  try {
    return createClient(url, key, { auth: { flowType: "pkce" } }).auth;
  } catch {
    return null;
  }
}
const auth = configuredAuth();

export function Account({ session, loading }: { session: Session | null; loading: boolean }) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const { error: failure } = await auth.signInWithOtp({
        email,
        options: { emailRedirectTo: new URL(location.pathname, location.origin).href },
      });
      if (failure) throw failure;
      setNotice("Check your email for the sign-in link. Open it in this browser.");
    } catch { setError("The sign-in link could not be sent. Try again in a moment."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    if (!auth || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await auth.signOut({ scope: "local" });
      if (failure) throw failure;
      setNotice("Signed out.");
    } catch { setError("Could not sign out. Try again."); }
    finally { setBusy(false); }
  }

  return <div className="field-page">
    <header className="field-heading"><h1>Account</h1><p>Sign in with an email link. Demo records stay in this browser.</p></header>
    <section className="ws-card">
      {!auth ? <p>Account sign-in is unavailable on this build. You can still use the sample workspace.</p> :
        loading ? <p role="status">Checking your account…</p> :
        session ? <>
          <h2>Signed in</h2><p>{session.user.email}</p>
          <button type="button" className="ws-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
        </> :
        <form onSubmit={signIn}>
          <label>Email address<input type="email" name="email" required autoComplete="email" /></label>
          <button type="submit" className="ws-button" disabled={busy}>{busy ? "Sending…" : "Send sign-in link"}</button>
        </form>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{notice}</p>
    </section>
  </div>;
}

export function useAccount() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(auth));
  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((_event, current) => {
      setSession(current);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return { session, loading };
}
