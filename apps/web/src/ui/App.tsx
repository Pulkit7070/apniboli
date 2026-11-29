import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { type FieldId, type FormState, type SyncStatus } from "@apniboli/core";
import { createLiveRuntime, type AgentRuntime } from "../agent";
import { Icon } from "./icons";
import { Dock } from "./Dock";
import { FieldList } from "./FieldList";
import { SyncPill } from "./SyncPill";
import { FIELD_LABELS, formatValue } from "./format";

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
      if (active) {
        active.sync.stop();
        void active.controller.reset();
      }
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

type AppProps = { readonly onBack?: (() => void) | undefined; readonly onHistory?: (() => void) | undefined };

function Header({ status, online, onBack }: AppProps & { readonly status: SyncStatus | null; readonly online: boolean }) {
  return (
    <header className="intake-header border-b border-line">
      <div className="mx-auto flex min-h-16 max-w-[1120px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {onBack ? (
            <button type="button" className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold text-brand" onClick={onBack}>
              <Icon name="arrow" className="size-4 rotate-180" />Back to workspace
            </button>
          ) : null}
          <h1 className="inline-flex items-center gap-1.5 text-sm font-extrabold" aria-label="Apni Boli">
            <img src="/brand/apni-boli-mark.svg" alt="" width="26" height="26" /><span>apniboli</span>
          </h1>
        </div>
        <SyncPill status={status} online={online} />
      </div>
    </header>
  );
}

function PrimaryButton({ onClick, icon, label }: { readonly onClick: () => void; readonly icon: "mic" | "plus"; readonly label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="intake-primary flex min-h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-full px-4 shadow-sm transition-colors duration-200"
    >
      <Icon name={icon} className="size-6" />
      <span className="font-bold">{label}</span>
    </button>
  );
}

function SecondaryButton({ onClick, label }: { readonly onClick: () => void; readonly label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 transition-colors duration-200 hover:bg-canvas"
    >
      <Icon name="plus" className="size-5 text-brand" />
      <span className="font-semibold">{label}</span>
    </button>
  );
}

function Panel({ children, tone = "bg-surface border-line" }: { readonly children: ReactNode; readonly tone?: string }) {
  return <section className={`flex flex-col gap-3 rounded-3xl border p-4 ${tone}`}>{children}</section>;
}

function Screen({ runtime, onBack, onHistory }: AppProps & { readonly runtime: AgentRuntime }) {
  const { controller } = runtime;
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const status = useSyncStatus(runtime);
  const online = useOnline();
  const { state, phase, resumable, visible, record } = snapshot;
  const [showFields, setShowFields] = useState(false);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const portalRef = status?.kind === "saved" && status.recordId === record?.id ? status.portalRef : null;
  const live = phase !== "idle" && record === null;
  const name = state?.answers.full_name ? formatValue("full_name", state.answers.full_name.value).en : null;
  const count = state ? progress(state, visible) : null;

  return (
    <div className="intake-shell flex min-h-dvh flex-col">
      <Header status={status} online={online} onBack={onBack} />
      {new URLSearchParams(window.location.search).has("demo") ? (
        <aside className="bg-warn-soft px-4 py-2 text-center text-sm">
          Practice mode <a className="ml-2 underline" href={window.location.pathname}>Exit practice</a>
        </aside>
      ) : null}
      <main className="intake-main" data-live={live}>
        {!state ? (
          <>
            <section className="welcome">
              <div className="welcome-content">
                <span className="welcome-label"><Icon name="waveform" className="size-5" /> Hindi voice intake</span>
                <h2>Register by speaking</h2>
                <p className="max-w-sm text-sm text-muted">
                  Answer questions in Hindi and confirm the details as you go.
                </p>
                <PrimaryButton onClick={() => void controller.startNew()} icon="mic" label="Start registration" />
                {window.location.search === "" ? <a className="justify-self-start text-sm font-semibold text-brand underline" href="?demo">Try practice mode</a> : null}
              </div>
            </section>
            <Panel>
              <h2 className="font-bold">How it works</h2>
              <ol className="intake-steps grid grid-cols-3 gap-3 text-sm">
                <li><Icon name="volume" /><strong>Listen</strong><span>Hear the next question.</span></li>
                <li><Icon name="mic" /><strong>Speak</strong><span>Answer in your own words.</span></li>
                <li><Icon name="check" /><strong>Check</strong><span>Confirm what was captured.</span></li>
              </ol>
              <p className="text-sm text-muted">This prototype saves records in this browser and syncs to a demo portal. Use sample details.</p>
            </Panel>
          </>
        ) : null}

        {state && resumable && phase === "idle" ? (
          <Panel tone="bg-warn-soft border-warn/40">
            <div>
              <h2 className="text-xl font-bold">Unfinished registration found</h2>
            </div>
            <p className="text-base">
              {name ?? "Unnamed registration"}
              <span className="block text-sm text-muted">
                {count?.done} of {count?.total} answered, started {new Date(state.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </p>
            {state.pendingConfirm ? (
              <p className="text-sm">
                Waiting to confirm <strong>{FIELD_LABELS[state.pendingConfirm.field].en}</strong>: {formatValue(state.pendingConfirm.field, state.pendingConfirm.candidate.value).en}
              </p>
            ) : state.activeField ? (
              <p className="text-sm">
                Next question: <strong>{FIELD_LABELS[state.activeField].en}</strong>
              </p>
            ) : null}
            <PrimaryButton onClick={() => void controller.resume()} icon="mic" label="Resume where you left off" />
            <SecondaryButton onClick={() => {
              if (window.confirm("Start a new registration and leave this draft?")) {
                void controller.reset().then(() => controller.startNew());
              }
            }} label="Start new" />
          </Panel>
        ) : null}

        {record ? (
          <Panel tone="bg-ok-soft border-ok/40">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok text-white">
                <Icon name="check" className="size-6" />
              </span>
              <div>
                <h2 className="text-xl font-bold">Registration complete</h2>
              </div>
            </div>
            <p className="text-base">
              {name ?? "Record"} · {Object.keys(record.fields).length} answers saved
              <span className="block text-sm text-muted">
                {status?.kind === "saved" && status.recordId === record.id ? `Synced to demo portal as ${status.portalRef}` : "Saved in this browser. Upload will retry automatically."}
              </span>
            </p>
            {portalRef ? (
              <button type="button" className="form-action" onClick={() => {
                setCopyError(false);
                void navigator.clipboard.writeText(portalRef).then(() => setCopiedRef(portalRef), () => setCopyError(true));
              }}>
                {copiedRef === portalRef ? "Reference copied" : "Copy reference"}
              </button>
            ) : null}
            {copyError ? <p role="status">Select and copy the reference shown above.</p> : null}
            {onHistory && !new URLSearchParams(window.location.search).has("demo") ? <button type="button" className="form-action" onClick={onHistory}>Open registration history</button> : null}
            <PrimaryButton onClick={() => void controller.reset().then(() => controller.startNew())} icon="plus" label="Next registration" />
          </Panel>
        ) : null}

        {live ? <Dock snapshot={snapshot} onSubmit={(text) => void controller.submitText(text)} onStop={controller.bargeIn} /> : null}
        {state ? (
          <section className="intake-review" aria-labelledby="intake-review-heading">
            <h2 id="intake-review-heading">Captured answers</h2>
            {count ? (
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={count.total} aria-valuenow={count.done} aria-label="Answered fields">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${count.total ? (count.done / count.total) * 100 : 0}%` }} />
                </div>
                <span className="text-sm font-semibold text-muted">
                  {count.done}/{count.total} answered
                </span>
              </div>
            ) : null}

            {live && !showFields && count?.done ? (
              <dl className="intake-captured">
                {visible.map((field) => {
                  const answer = state.answers[field];
                  return answer ? <div key={field}><dt>{FIELD_LABELS[field].en}</dt><dd>{formatValue(field, answer.value).en}</dd></div> : null;
                })}
              </dl>
            ) : null}
            <button className="form-action" type="button" aria-expanded={showFields || !live} aria-controls="registration-fields" onClick={() => setShowFields(!showFields)} hidden={!live}>
              {showFields ? "Hide answers" : "Review or correct answers"}
            </button>
            <div id="registration-fields" hidden={live && !showFields}>
              {live && !showFields ? null : <FieldList state={state} visible={visible} live={live} />}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}

export function App({ onBack, onHistory }: AppProps = {}) {
  const { runtime, error } = useRuntime();
  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-3 p-6">
        {onBack ? <button type="button" className="form-action self-start" onClick={onBack}>Back to workspace</button> : null}
        <h1 className="text-xl font-bold text-bad">Registration could not start</h1>
        <p className="text-muted">Reload the page to try again, or open practice mode.</p>
        <a className="font-semibold text-brand underline" href="?demo">
          Open practice mode
        </a>
      </main>
    );
  }
  if (!runtime) return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-3 p-6">
      {onBack ? <button type="button" className="form-action self-start" onClick={onBack}>Back to workspace</button> : null}
      <p role="status" className="text-muted">Loading registration…</p>
    </main>
  );
  return <Screen runtime={runtime} onBack={onBack} onHistory={onHistory} />;
}
