import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { type FieldId, type FormState, type SyncStatus } from "@apniboli/core";
import { createLiveRuntime, type AgentRuntime } from "../agent";
import { Dock } from "./Dock";
import { FieldList } from "./FieldList";
import { Icon } from "./icons";
import { SyncPill } from "./SyncPill";
import { formatValue } from "./format";

function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("online", notify);
      window.addEventListener("offline", notify);
      return () => {
        window.removeEventListener("online", notify);
        window.removeEventListener("offline", notify);
      };
    },
    () => navigator.onLine,
  );
}

function useRuntime(): { runtime: AgentRuntime | null; error: string | null } {
  const [result, setResult] = useState<{ runtime: AgentRuntime | null; error: string | null }>({ runtime: null, error: null });
  useEffect(() => {
    let cancelled = false;
    let active: AgentRuntime | null = null;
    const demo = new URLSearchParams(window.location.search).get("demo");
    (async () => {
      try {
        const runtime = demo === null ? createLiveRuntime() : (await import("./demo")).createDemoRuntime(demo);
        if (cancelled) return;
        active = runtime;
        runtime.sync.start();
        setResult({ runtime, error: null });
        await runtime.controller.load();
      } catch (error) {
        if (!cancelled) setResult({ runtime: null, error: error instanceof Error ? error.message : String(error) });
      }
    })();
    return () => {
      cancelled = true;
      active?.sync.stop();
    };
  }, []);
  return result;
}

function useSyncStatus(runtime: AgentRuntime): SyncStatus | null {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  useEffect(() => runtime.sync.subscribe(setStatus), [runtime]);
  return status;
}

function progress(state: FormState, visible: readonly FieldId[]): { done: number; total: number } {
  return { done: visible.filter((id) => state.answers[id]).length, total: visible.length };
}

function Header({ status, online }: { readonly status: SyncStatus | null; readonly online: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="text-xl leading-tight font-extrabold text-brand-strong">अपनी बोली</h1>
          <p className="text-xs text-muted">ApniBoli · मातृ पंजीकरण</p>
        </div>
        <SyncPill status={status} online={online} />
      </div>
    </header>
  );
}

function PrimaryButton({ onClick, icon, hi, en }: { readonly onClick: () => void; readonly icon: "mic" | "plus"; readonly hi: string; readonly en: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-brand px-4 text-white shadow-sm transition-colors duration-200 hover:bg-brand-strong"
    >
      <Icon name={icon} className="size-6" />
      <span className="text-left leading-tight">
        <span className="block text-lg font-bold">{hi}</span>
        <span className="block text-sm opacity-90">{en}</span>
      </span>
    </button>
  );
}

function SecondaryButton({ onClick, hi, en }: { readonly onClick: () => void; readonly hi: string; readonly en: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 transition-colors duration-200 hover:bg-canvas"
    >
      <Icon name="plus" className="size-5 text-brand" />
      <span className="font-semibold">{hi}</span>
      <span className="text-sm text-muted">· {en}</span>
    </button>
  );
}

function Panel({ children, tone = "bg-white border-line" }: { readonly children: ReactNode; readonly tone?: string }) {
  return <section className={`flex flex-col gap-3 rounded-3xl border p-4 ${tone}`}>{children}</section>;
}

function Screen({ runtime }: { readonly runtime: AgentRuntime }) {
  const { controller } = runtime;
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const status = useSyncStatus(runtime);
  const online = useOnline();
  const { state, phase, resumable, visible, record } = snapshot;
  const [showFields, setShowFields] = useState(false);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const portalRef = status?.kind === "saved" && status.recordId === record?.id ? status.portalRef : null;
  const live = phase !== "idle" && phase !== "done";
  const name = state?.answers.full_name ? formatValue("full_name", state.answers.full_name.value).hi : null;
  const count = state ? progress(state, visible) : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <Header status={status} online={online} />
      {new URLSearchParams(window.location.search).has("demo") ? (
        <aside className="bg-warn-soft px-4 py-2 text-center text-sm">
          अभ्यास · Practice mode <a className="ml-2 underline" href={window.location.pathname}>Exit practice</a>
        </aside>
      ) : null}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-6 sm:px-8 sm:py-10">
        {!state ? (
          <>
            <section className="welcome">
              <div className="welcome-mic"><Icon name="mic" className="size-9" /></div>
              <p className="welcome-label">मातृ स्वास्थ्य · Maternal health</p>
              <h2>बोलकर पंजीकरण करें</h2>
              <p className="text-xl">Register by speaking</p>
              <p className="max-w-sm text-sm text-white/85">
                Answer one question at a time in Hindi. ApniBoli fills in the form and reads back details for you to check.
              </p>
              <PrimaryButton onClick={() => void controller.startNew()} icon="mic" hi="पंजीकरण शुरू करें" en="Start registration" />
            </section>
            <Panel>
              <h2 className="font-bold">कैसे काम करता है · How it works</h2>
              <ol className="grid gap-3 text-sm sm:grid-cols-3">
                <li><strong>सुनें · Listen</strong><br />Hear the next question.</li>
                <li><strong>बोलें · Speak</strong><br />Answer in your own words.</li>
                <li><strong>जाँचें · Check</strong><br />Confirm what was captured.</li>
              </ol>
              <p className="text-sm text-muted">This prototype saves records in this browser and syncs to a demo portal. Use sample details.</p>
              {window.location.search === "" ? <a className="font-semibold text-brand underline" href="?demo">अभ्यास करें · Try practice mode</a> : null}
            </Panel>
          </>
        ) : null}

        {state && resumable && phase === "idle" ? (
          <Panel tone="bg-warn-soft border-warn/40">
            <div>
              <h2 className="text-xl font-bold">अधूरा पंजीकरण मिला</h2>
              <p className="text-sm text-muted">Unfinished registration found</p>
            </div>
            <p className="text-base">
              {name ?? "बिना नाम"} · {count?.done}/{count?.total} भरे
              <span className="block text-sm text-muted">
                {count?.done} of {count?.total} answered, started {new Date(state.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </p>
            <PrimaryButton onClick={() => void controller.resume()} icon="mic" hi="वहीं से जारी रखें" en="Resume where you left off" />
            <SecondaryButton onClick={() => {
              if (window.confirm("अधूरा फ़ॉर्म छोड़ें? Start a new registration and leave this draft?")) {
                void controller.reset().then(() => controller.startNew());
              }
            }} hi="नया शुरू करें" en="Start new" />
          </Panel>
        ) : null}

        {phase === "done" && record ? (
          <Panel tone="bg-ok-soft border-ok/40">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok text-white">
                <Icon name="check" className="size-6" />
              </span>
              <div>
                <h2 className="text-xl font-bold">पंजीकरण पूरा हुआ</h2>
                <p className="text-sm text-muted">Registration complete</p>
              </div>
            </div>
            <p className="text-base">
              {name ?? "रिकॉर्ड"} · {Object.keys(record.fields).length} जवाब फ़ोन में सेव
              <span className="block text-sm text-muted">
                {status?.kind === "saved" && status.recordId === record.id ? `Synced to demo portal as ${status.portalRef}` : "Saved on this phone, it uploads when the network is back"}
              </span>
            </p>
            {portalRef ? (
              <button type="button" className="form-action" onClick={() => {
                setCopyError(false);
                void navigator.clipboard.writeText(portalRef).then(() => setCopiedRef(portalRef), () => setCopyError(true));
              }}>
                {copiedRef === portalRef ? "कॉपी हो गया · Reference copied" : "संदर्भ कॉपी करें · Copy reference"}
              </button>
            ) : null}
            {copyError ? <p role="status">Select and copy the reference shown above.</p> : null}
            <PrimaryButton onClick={() => void controller.reset().then(() => controller.startNew())} icon="plus" hi="अगला पंजीकरण" en="Next registration" />
          </Panel>
        ) : null}

        {state && count ? (
          <div className="flex items-center gap-3 px-1">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={count.total} aria-valuenow={count.done} aria-label="Answered fields">
              <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${count.total ? (count.done / count.total) * 100 : 0}%` }} />
            </div>
            <span className="text-sm font-semibold text-muted">
              {count.done}/{count.total} भरे · answered
            </span>
          </div>
        ) : null}

        {state ? (
          <>
            <button className="form-action" type="button" aria-expanded={showFields || !live} aria-controls="registration-fields" onClick={() => setShowFields(!showFields)} hidden={!live}>
              {showFields ? "फ़ॉर्म छिपाएँ · Hide form" : "जवाब देखें · Review answers"}
            </button>
            <div id="registration-fields" hidden={live && !showFields}>
              {live && !showFields ? null : <FieldList state={state} visible={visible} live={live} />}
            </div>
          </>
        ) : null}
      </main>
      {live ? <Dock snapshot={snapshot} onSubmit={(text) => void controller.submitText(text)} onStop={controller.bargeIn} /> : null}
    </div>
  );
}

export function App() {
  const { runtime, error } = useRuntime();
  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-3 p-6">
        <h1 className="text-xl font-bold text-bad">ऐप शुरू नहीं हो पाया</h1>
        <p className="text-muted">The app could not start: {error}</p>
        <a className="font-semibold text-brand underline" href="?demo">
          डेमो खोलें · Open the demo
        </a>
      </main>
    );
  }
  if (!runtime) return <main className="grid min-h-dvh place-items-center text-muted">लोड हो रहा है · Loading</main>;
  return <Screen runtime={runtime} />;
}
