import { useState, type FormEvent } from "react";
import type { AgentSnapshot, Phase } from "../agent";
import { Icon } from "./icons";

const MIC_LOOK: Record<Phase, { readonly hi: string; readonly en: string }> = {
  idle: { hi: "रुका हुआ", en: "Paused" },
  listening: { hi: "बोलिए, सुन रहे हैं", en: "Listening" },
  transcribing: { hi: "समझ रहे हैं…", en: "Thinking" },
  extracting: { hi: "समझ रहे हैं…", en: "Thinking" },
  speaking: { hi: "बोल रहे हैं", en: "Speaking, talk to interrupt" },
  done: { hi: "पूरा हुआ", en: "Finished" },
};

function heardLabel(via: string | null): string {
  if (via === "typed") return "लिखा";
  if (via && /vosk|offline/i.test(via)) return "ऑफ़लाइन सुना";
  return "सुना";
}

function MicState({ snapshot, onStop }: { readonly snapshot: AgentSnapshot; readonly onStop: () => void }) {
  const { phase, micAvailable } = snapshot;
  const look = MIC_LOOK[phase];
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
        <p className="text-lg font-bold leading-tight">{muted ? "माइक बंद, लिखकर जवाब दें" : look.hi}</p>
        <p className="text-sm text-muted">{muted ? "Mic unavailable, type the answer" : look.en}</p>
      </div>
      {phase === "speaking" ? (
        <button
          type="button"
          onClick={onStop}
          className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold transition-colors duration-200 hover:bg-canvas"
        >
          <Icon name="stop" className="size-4" />
          रोकें
          <span className="sr-only">Stop speaking</span>
        </button>
      ) : null}
    </div>
  );
}

export function Dock({ snapshot, onSubmit, onStop }: { readonly snapshot: AgentSnapshot; readonly onSubmit: (text: string) => void; readonly onStop: () => void }) {
  const [draft, setDraft] = useState("");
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
        <div className="flex flex-col gap-1.5 text-sm">
          <p className="flex gap-2">
            <span className="w-16 shrink-0 font-semibold text-muted">{heardLabel(snapshot.heardVia)}</span>
            <span className="min-w-0 break-words">{snapshot.lastTranscript ? `“${snapshot.lastTranscript}”` : <span className="text-muted">अभी कुछ नहीं · Nothing yet</span>}</span>
          </p>
          <p className="rounded-xl bg-brand-soft px-3 py-2 text-base" aria-live="polite">
            <span className="block text-xs font-semibold text-brand-strong">अपनी बोली</span>
            <span className="min-w-0 font-medium break-words">{snapshot.lastAgentLine?.text ?? "…"}</span>
          </p>
        </div>
        <MicState snapshot={snapshot} onStop={onStop} />
        {snapshot.error ? (
          <p className="flex items-start gap-1.5 rounded-lg bg-bad-soft px-3 py-1.5 text-xs text-bad">
            <Icon name="alert" className="mt-0.5 size-3.5 shrink-0" />
            <span className="break-words">{snapshot.error}</span>
          </p>
        ) : null}
        <details className="text-sm text-muted">
          <summary className="cursor-pointer font-semibold text-brand-strong">बोलने में मदद · Voice help</summary>
          <p>Say “दोबारा” to hear the question again, “हाँ” or “नहीं” to confirm, or “उम्र गलत है, सही है 26” to correct an answer.</p>
        </details>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("दोबारा बोलिए")}>
            फिर सुनें · Repeat
          </button>
          {snapshot.state?.pendingConfirm ? (
            <>
              <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("हाँ")}>हाँ · Yes</button>
              <button type="button" disabled={busy} className="form-action disabled:opacity-50" onClick={() => onSubmit("नहीं")}>नहीं · No</button>
            </>
          ) : null}
        </div>
        {snapshot.phase !== "done" ? (
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor="typed-transcript" className="sr-only">
              लिखकर जवाब दें, Type the answer
            </label>
            <input
              id="typed-transcript"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="लिखकर जवाब दें · Type the answer"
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
              <span className="sr-only">भेजें, Send</span>
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
