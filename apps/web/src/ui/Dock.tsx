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

const QUICK_REPLIES = {
  repeat: { send: "दोबारा बोलिए", label: "Repeat question", heard: "Asked to repeat the question" },
  yes: { send: "हाँ", label: "Yes, correct", heard: "Confirmed the answer" },
  no: { send: "नहीं", label: "No, change it", heard: "Rejected the answer" },
} as const;

type QuickReply = (typeof QUICK_REPLIES)[keyof typeof QUICK_REPLIES];

function quickReplyFor(transcript: string | null): QuickReply | null {
  return Object.values(QUICK_REPLIES).find((reply) => reply.send === transcript) ?? null;
}

function heardLabel(via: string | null): string {
  if (via === "typed") return "You typed";
  if (via && /vosk|offline/i.test(via)) return "Heard offline";
  return "You said";
}

function promptLabel(snapshot: AgentSnapshot, quick: QuickReply | null): string {
  if (snapshot.state?.pendingConfirm) return "Check this answer";
  if (snapshot.lastAgentLine?.purpose === "reprompt") return "Answer again";
  if (quick === QUICK_REPLIES.repeat) return "Question repeated";
  return "Current question";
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
  const quick = quickReplyFor(snapshot.lastTranscript);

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
            <span className="block text-xs font-semibold text-brand-strong">{promptLabel(snapshot, quick)}</span>
            <span className="break-words font-medium">{prompt}</span>
          </p>
        ) : null}
        <p className="flex flex-wrap gap-x-2 text-sm" aria-live="polite">
          {quick ? (
            <span className="font-semibold text-muted">{quick.heard}</span>
          ) : snapshot.lastTranscript ? (
            <>
              <span className="font-semibold text-muted">{heardLabel(snapshot.heardVia)}</span>
              <span className="min-w-0 break-words">“{snapshot.lastTranscript}”</span>
            </>
          ) : (
            <span className="text-muted">No answer yet</span>
          )}
        </p>
        {snapshot.error ? (
          <details className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
            <summary className="cursor-pointer font-semibold">Something went wrong · Technical details</summary>
            <p className="mt-1 break-words">{snapshot.error}</p>
          </details>
        ) : null}
        {snapshot.phase !== "done" ? (
          <div className="flex flex-wrap items-center gap-2">
            {pending ? (
              <>
                <button type="button" disabled={busy} className="flex min-h-11 min-w-36 flex-1 cursor-pointer items-center justify-center whitespace-nowrap gap-1.5 rounded-xl bg-ok px-3 font-semibold text-white transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => onSubmit(QUICK_REPLIES.yes.send)}>
                  <Icon name="check" className="size-5" />
                  {QUICK_REPLIES.yes.label}
                </button>
                <button type="button" disabled={busy} className="flex min-h-11 min-w-36 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-bad/40 bg-bad-soft px-3 font-semibold text-bad transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => onSubmit(QUICK_REPLIES.no.send)}>
                  {QUICK_REPLIES.no.label}
                </button>
              </>
            ) : null}
            <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit(QUICK_REPLIES.repeat.send)}>
              {QUICK_REPLIES.repeat.label}
            </button>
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
              placeholder={pending ? "Or type the right answer" : "Type your answer"}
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
