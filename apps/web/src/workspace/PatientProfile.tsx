import { loadVisits } from "./Visits";
import { useState, type FormEvent } from "react";

type Note = { id: string; text: string };

const timeline = [
  { date: "2026-11-18", label: "Follow-up visit", detail: "Reviewed the daily activity log and discussed questions for the next visit." },
  { date: "2026-11-04", label: "Phone check-in", detail: "Confirmed the follow-up appointment." },
  { date: "2026-10-21", label: "First visit", detail: "Discussed daily routines and recorded the patient's goals for follow-up." },
];

function readNotes(key: string): Note[] {
  const stored = localStorage.getItem(key);
  const notes: unknown = stored === null ? [] : JSON.parse(stored);
  if (!Array.isArray(notes)) return [];
  return notes.filter((note: unknown): note is Note =>
    typeof note === "object" && note !== null &&
    "id" in note && typeof note.id === "string" &&
    "text" in note && typeof note.text === "string",
  );
}

type ProfileProps = { name: string; onBack: () => void; onSchedule: () => void };

export function PatientProfile(props: ProfileProps) {
  return <Profile key={props.name} {...props} />;
}

function Profile({ name, onBack, onSchedule }: ProfileProps) {
  const visits = loadVisits().filter((visit) => visit.family === name).sort((a, b) => b.date.localeCompare(a.date));
  const storageKey = `apniboli:prototype:patient-notes:${name}`;
  const [{ notes, error }, setNotes] = useState<{ notes: Note[]; error: string }>(() => {
    try {
      return { notes: readNotes(storageKey), error: "" };
    } catch {
      return { notes: [], error: "Saved notes could not be loaded." };
    }
  });
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  function changeNotes(update: (current: Note[]) => Note[]) {
    try {
      const next = update(readNotes(storageKey));
      localStorage.setItem(storageKey, JSON.stringify(next));
      setNotes({ notes: next, error: "" });
      return true;
    } catch {
      setNotes({ notes, error: "The change could not be saved in this browser." });
      return false;
    }
  }

  function resetEditor() {
    setDraft("");
    setEditingId(null);
  }

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;

    const saved = changeNotes((current) => {
      if (editingId === null) return [{ id: crypto.randomUUID(), text }, ...current];
      if (!current.some((note) => note.id === editingId)) {
        throw new Error("Note no longer exists");
      }
      return current.map((note) => note.id === editingId ? { ...note, text } : note);
    });
    if (saved) resetEditor();
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="ws-button" onClick={onBack}>Back to patients</button>
        <button type="button" className="ws-button" onClick={onSchedule}>Schedule a visit</button>
      </div>
      <header className="ws-card">
        <p className="ws-eyebrow">Patient profile</p>
        <h1>{name}</h1>
        <span className="ws-chip">Fictional patient</span>
        <p>Prototype only. Use fictional information. Notes are stored in this browser.</p>
        <dl>
          <dt>Age</dt>
          <dd>42</dd>
          <dt>Preferred language</dt>
          <dd>English</dd>
        </dl>
      </header>

      <section className="ws-card">
        <h2>Visit timeline</h2>
        {visits.length ? (
          <ul className="my-3 grid gap-2">
            {visits.map((visit) => <li key={visit.id} className="flex flex-wrap items-center gap-2">
              <time dateTime={visit.date}>{visit.date}</time>
              <strong>{visit.purpose}</strong>
              <span className="ws-chip">{visit.status === "completed" ? "Completed" : "Upcoming"}</span>
            </li>)}
          </ul>
        ) : <p>No visits planned for this patient yet.</p>}
        <h3 className="mt-4 font-semibold">Sample history</h3>
        <ol className="mt-2 grid gap-3">
          {timeline.map(({ date, label, detail }) => (
            <li key={date}>
              <time dateTime={date}>{new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
                dateStyle: "medium",
                timeZone: "UTC",
              })}</time>
              <h3>{label}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="ws-card">
        <h2>Notes</h2>
        <form onSubmit={saveNote}>
          <label>
            {editingId === null ? "New note" : "Edit note"}
            <textarea rows={3} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </label>
          <button type="submit" className="ws-button" disabled={!draft.trim()}>
            {editingId === null ? "Add note" : "Save changes"}
          </button>
          {editingId !== null && (
            <button type="button" className="ws-button" onClick={resetEditor}>Cancel</button>
          )}
        </form>
        {error && <p role="alert">{error}</p>}
        {notes.length === 0 && !error && <p>No notes yet.</p>}
        {notes.length > 0 && (
          <ul>
            {notes.map((note) => (
              <li key={note.id}>
                <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{note.text}</p>
                <button type="button" className="ws-button" onClick={() => {
                  setEditingId(note.id);
                  setDraft(note.text);
                }}>Edit</button>
                <button type="button" className="ws-button" onClick={() => {
                  const deleted = changeNotes((current) => current.filter(({ id }) => id !== note.id));
                  if (deleted && editingId === note.id) resetEditor();
                }}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
