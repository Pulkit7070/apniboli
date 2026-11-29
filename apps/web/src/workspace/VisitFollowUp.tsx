import { useState, type FormEvent } from "react";
import { useHindiDictation } from "./useHindiDictation";
import { Icon } from "../ui/icons";
import { loadQueue, localDate, persistQueue } from "./FollowUps";

const maxLength = 100;

export function VisitFollowUp({ patient }: { patient: string }) {
  const [draft, setDraft] = useState("");
  const [due, setDue] = useState(() => localDate(1));
  const [items, setItems] = useState(loadQueue);
  const [notice, setNotice] = useState("");
  const { capture, error, setError, status, record, cancel } = useHindiDictation((transcript) => {
    setDraft(transcript);
    setNotice("Review the transcript before adding the follow-up.");
    if (transcript.length > maxLength) setError("Shorten the next action to 100 characters before saving.");
  });
  const actions = items.filter((item) => item.patient === patient).sort((a, b) => a.due.localeCompare(b.due));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (capture !== "idle" || !draft.trim() || draft.trim().length > maxLength || !due || due < localDate()) return;
    const next = [...loadQueue(), {
      id: crypto.randomUUID(),
      title: `${patient} · ${draft.trim()}`,
      due,
      status: "open" as const,
      patient,
    }];
    try {
      persistQueue(next);
      setItems(next);
      setDraft("");
      setError("");
      setNotice("Follow-up added to the queue.");
    } catch {
      setError("The follow-up could not be saved in this browser.");
    }
  }

  return (
    <section className="ws-card" aria-labelledby="visit-follow-up">
      <h2 id="visit-follow-up">After the visit</h2>
      <p>Dictate the next action in Hindi or type it. Confirm the transcript and choose when it’s due.</p>
      <div className="flex flex-wrap items-center gap-3">
        {capture === "idle" ? (
          <button type="button" className="ws-button inline-flex items-center gap-2" onClick={() => { setNotice(""); void record(); }}>
            <Icon name="mic" className="size-4" /> Dictate next action
          </button>
        ) : (
          <button type="button" className="ws-button" onClick={cancel}>Cancel dictation</button>
        )}
        <span role="status">{status || notice}</span>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      <form onSubmit={save}>
        <label>Next action<textarea rows={2} required maxLength={maxLength} value={draft} onChange={(event) => { setDraft(event.target.value); setError(""); }} /></label>
        <label>Due date<input type="date" required min={localDate()} value={due} onChange={(event) => setDue(event.target.value)} /></label>
        <button type="submit" className="ws-button" disabled={capture !== "idle" || !draft.trim() || draft.trim().length > maxLength || !due}>Add to follow-up queue</button>
      </form>
      {actions.length ? (
        <ul className="grid gap-2" aria-label="Patient follow-ups">
          {actions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2 border-t border-line py-2 text-sm">
              <span>{item.title.slice(patient.length + 3)}</span>
              <time className="text-muted" dateTime={item.due}>{item.due}</time>
              <span className="ws-chip">{item.status === "open" ? "Open" : "Resolved"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
