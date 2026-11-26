import { useState, type FormEvent } from "react";
import type { AgentSnapshot, Phase } from "../agent";
import { formatPrompt } from "./format";
import { Icon } from "./icons";

const MIC_STATUS: Record<Phase, string> = {
  idle: "Paused",
  listening: "Listening",
  transcribing: "Transcribing",
  extracting: "Processing your answer",
  speaking: "Speaking",
  done: "Finished",
};

function heardLabel(via: string | null): string {
  if (via === "typed") return "Typed answer";
  if (via && /vosk|offline/i.test(via)) return "Offline transcript";
  return "Transcript";
}

function MicState({ snapshot, onStop }: { readonly snapshot: AgentSnapshot; readonly onStop: () => void }) {
  const { phase, micAvailable } = snapshot;
  const thinking = phase === "transcribing" || phase === "extracting";
  const muted = phase === "listening" && !micAvailable;
  const orb =
    phase === "speaking" ? "bg-ok text-white" : thinking ? "bg-warn text-white" : phase === "listening" && micAvailable ? "listening-ring bg-brand text-white" : "bg-line text-muted";
  return (
    <div className="flex items-center gap-3">
      <span className={`grid size-14 shrink-0 place-items-center rounded-full transition-colors duration-200 ${orb}`} aria-hidden="true">
        {phase === "speaking" ? (
          <span className="flex h-6 items-center gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="speak-bar block h-6 w-1 rounded-full bg-white" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
        ) : thinking ? (
          <Icon name="spinner" className="size-7 animate-spin" />
        ) : (
          <Icon name={muted ? "micOff" : "mic"} className="size-7" />
        )}
      </span>
      <div className="min-w-0 flex-1" role="status" aria-live="polite">
        <p className="font-semibold leading-tight">{muted ? "Microphone unavailable" : MIC_STATUS[phase]}</p>
        {muted || phase === "speaking" ? (
          <p className="text-sm text-muted">{muted ? "Type your answer below." : "Speak to interrupt."}</p>
        ) : null}
      </div>
      {phase === "speaking" ? (
        <button
          type="button"
          onClick={onStop}
          className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold transition-colors duration-200 hover:bg-canvas"
        >
          <Icon name="stop" className="size-4" />
          Stop speaking
        </button>
      ) : null}
    </div>
  );
}

export function Dock({ snapshot, onSubmit, onStop }: { readonly snapshot: AgentSnapshot; readonly onSubmit: (text: string) => void; readonly onStop: () => void }) {
  const [draft, setDraft] = useState("");
  const pending = snapshot.state?.pendingConfirm;
  const prompt = formatPrompt(snapshot.lastAgentLine, snapshot.state);
  const busy = snapshot.phase === "transcribing" || snapshot.phase === "extracting";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    onSubmit(text);
    setDraft("");
  };

  return (
    <div className="sticky bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgb(15_46_54/0.08)] backdrop-blur">
      <div className="mx-auto flex max-w-2xl flex-col gap-3 px-4 pt-3 pb-3">
        <MicState snapshot={snapshot} onStop={onStop} />
        {prompt && snapshot.phase !== "done" ? (
          <p className="rounded-xl bg-brand-soft px-3 py-2.5 text-base" aria-live="polite">
            <span className="block text-xs font-semibold text-brand-strong">{pending ? "Confirm your answer" : "Current question"}</span>
            <span className="break-words font-medium">{prompt}</span>
          </p>
        ) : null}
        <p className="flex flex-wrap gap-x-2 text-sm" aria-live="polite">
          <span className="font-semibold text-muted">{heardLabel(snapshot.heardVia)}</span>
          <span className="min-w-0 break-words">{snapshot.lastTranscript ? `“${snapshot.lastTranscript}”` : <span className="text-muted">No answer yet</span>}</span>
        </p>
        {snapshot.error ? (
          <details className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            <summary className="cursor-pointer font-semibold">Something went wrong · Technical details</summary>
            <p className="mt-1 break-words">{snapshot.error}</p>
          </details>
        ) : null}
        {snapshot.phase !== "done" ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("दोबारा बोलिए")}>
              Repeat question
            </button>
            {pending ? (
              <>
                <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("हाँ")}>Yes</button>
                <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("नहीं")}>No</button>
              </>
            ) : null}
          </div>
        ) : null}
        {snapshot.phase !== "done" ? (
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor="typed-transcript" className="sr-only">
              Type your answer
            </label>
            <input
              id="typed-transcript"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type your answer"
              autoComplete="off"
              enterKeyHint="send"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 text-base placeholder:text-muted focus:border-brand focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="grid min-h-11 min-w-11 cursor-pointer place-items-center rounded-xl bg-brand text-white transition-colors duration-200 hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="send" className="size-5" />
              <span className="sr-only">Send answer</span>
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
