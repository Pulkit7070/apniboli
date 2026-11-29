import { VisitFollowUp } from "./VisitFollowUp";
import { loadVisits } from "./Visits";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

type Note = { id: string; text: string; updatedAt?: string };

type TimelineEntry = {
  key: string;
  date: string;
  title: string;
  detail?: string;
  kind: "upcoming" | "completed" | "history";
};

const NOTE_LIMIT = 600;

const sampleHistory = [
  { date: "2026-11-18", label: "Follow-up visit", detail: "Reviewed the daily activity log and discussed questions for the next visit." },
  { date: "2026-11-04", label: "Phone check-in", detail: "Confirmed the follow-up appointment." },
  { date: "2026-10-21", label: "First visit", detail: "Discussed daily routines and recorded the patient's goals for follow-up." },
];

const kindStyles: Record<TimelineEntry["kind"], { label: string; background: string; color: string; dot: string }> = {
  upcoming: { label: "Upcoming", background: "#e6efff", color: "#305baf", dot: "bg-[#305baf]" },
  completed: { label: "Completed", background: "#e4f6ed", color: "#226d53", dot: "bg-[#226d53]" },
  history: { label: "Sample record", background: "#f8ecdf", color: "#854124", dot: "bg-[#c99070]" },
};

function formatDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
}

function formatTimestamp(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function initials(name: string) {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

function readNotes(key: string): Note[] {
  const stored = localStorage.getItem(key);
  const notes: unknown = stored === null ? [] : JSON.parse(stored);
  if (!Array.isArray(notes)) return [];
  return notes.filter((note: unknown): note is Note =>
    typeof note === "object" && note !== null &&
    "id" in note && typeof note.id === "string" &&
    "text" in note && typeof note.text === "string" &&
    (!("updatedAt" in note) || note.updatedAt === undefined || typeof note.updatedAt === "string"),
  );
}

type ProfileProps = { name: string; onBack: () => void; onSchedule: () => void };

export function PatientProfile(props: ProfileProps) {
  return <Profile key={props.name} {...props} />;
}

function Profile({ name, onBack, onSchedule }: ProfileProps) {
  const visits = loadVisits().filter((visit) => visit.family === name);
  const upcoming = visits.filter((visit) => visit.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
  const completed = visits.filter((visit) => visit.status === "completed").sort((a, b) => b.date.localeCompare(a.date));
  const nextVisit = upcoming[0];
  const lastVisit = completed[0];

  const past: TimelineEntry[] = [
    ...completed.map((visit): TimelineEntry => ({ key: visit.id, date: visit.date, title: visit.purpose, kind: "completed" })),
    ...sampleHistory.map(({ date, label, detail }): TimelineEntry => ({ key: `sample-${date}`, date, title: label, detail, kind: "history" })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const planned: TimelineEntry[] = upcoming.map((visit) => ({ key: visit.id, date: visit.date, title: visit.purpose, kind: "upcoming" }));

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
  const [status, setStatus] = useState("");
  const editorRef = useRef<HTMLTextAreaElement>(null);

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

  function startEditing(note: Note) {
    setEditingId(note.id);
    setDraft(note.text);
    setStatus("");
    editorRef.current?.focus();
  }

  function submitNote() {
    const text = draft.trim();
    if (!text) return;
    const updatedAt = new Date().toISOString();
    const wasEditing = editingId !== null;

    const saved = changeNotes((current) => {
      if (editingId === null) return [{ id: crypto.randomUUID(), text, updatedAt }, ...current];
      if (!current.some((note) => note.id === editingId)) {
        throw new Error("Note no longer exists");
      }
      return current.map((note) => note.id === editingId ? { ...note, text, updatedAt } : note);
    });
    if (saved) {
      resetEditor();
      setStatus(wasEditing ? "Note updated." : "Note added.");
    }
  }

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitNote();
  }

  function handleEditorKeys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submitNote();
    } else if (event.key === "Escape" && editingId !== null) {
      event.preventDefault();
      resetEditor();
    }
  }

  function deleteNote(note: Note) {
    const preview = note.text.length > 60 ? `${note.text.slice(0, 60)}...` : note.text;
    if (!window.confirm(`Delete this note?\n\n"${preview}"`)) return;
    const deleted = changeNotes((current) => current.filter(({ id }) => id !== note.id));
    if (deleted) {
      if (editingId === note.id) resetEditor();
      setStatus("Note deleted.");
    }
  }

  const facts = [
    { label: "Age", value: "42" },
    { label: "Preferred language", value: "English" },
    { label: "Next visit", value: nextVisit ? formatDate(nextVisit.date) : "Not scheduled" },
    { label: "Last completed visit", value: lastVisit ? formatDate(lastVisit.date) : "None recorded" },
  ];

  function renderEntries(entries: TimelineEntry[]) {
    return (
      <ol className="relative mt-3 grid gap-4 border-l-2 border-[#e8dfd2] pl-5">
        {entries.map((entry) => {
          const style = kindStyles[entry.kind];
          return (
            <li key={entry.key} className="relative">
              <span aria-hidden="true" className={`absolute top-1.5 -left-[27px] size-3 rounded-full ring-4 ring-white ${style.dot}`} />
              <div className="flex flex-wrap items-center gap-2">
                <time dateTime={entry.date} className="text-[13px] font-semibold text-[#675b51]">{formatDate(entry.date)}</time>
                <span className="ws-chip" style={{ background: style.background, color: style.color }}>{style.label}</span>
              </div>
              <h4 className="mt-1 font-semibold [overflow-wrap:anywhere]">{entry.title}</h4>
              {entry.detail && <p className="mt-0.5 text-sm text-[#675b51]">{entry.detail}</p>}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="ws-button" onClick={onBack}>Back to patients</button>
        <button type="button" className="ws-button" onClick={onSchedule}>Schedule a visit</button>
      </div>

      <header className="ws-card">
        <div className="flex flex-wrap items-center gap-4">
          <span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-2xl bg-[#f8ecdf] text-xl font-bold text-[#854124]">
            {initials(name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="ws-eyebrow">Patient profile</p>
            <h1 className="text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{name}</h1>
          </div>
          <span className="ws-chip">Fictional patient</span>
        </div>
        <p className="mt-3 text-sm text-[#675b51]">Prototype only. Use fictional information. Notes are stored in this browser.</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {facts.map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-[#e8dfd2] bg-[#fcf8f0] p-3">
              <dt className="text-xs font-semibold text-[#675b51]">{label}</dt>
              <dd className="mt-1 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section className="ws-card" aria-labelledby="profile-timeline">
        <div className="ws-section-title">
          <h2 id="profile-timeline">Visit timeline</h2>
          <span className="ws-chip">{visits.length} {visits.length === 1 ? "visit" : "visits"} recorded</span>
        </div>

        <h3 className="mt-2 font-semibold">Planned</h3>
        {planned.length ? renderEntries(planned) : (
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#ded0bf] p-3">
            <p className="text-sm text-[#675b51]">No visits planned for this patient yet.</p>
            <button type="button" className="ws-link" onClick={onSchedule}>Schedule one</button>
          </div>
        )}

        <h3 className="mt-5 font-semibold">History</h3>
        {renderEntries(past)}
      </section>

      <VisitFollowUp patient={name} />

      <section className="ws-card" aria-labelledby="profile-notes">
        <div className="ws-section-title">
          <h2 id="profile-notes">Notes</h2>
          <span className="ws-chip">{notes.length} {notes.length === 1 ? "note" : "notes"}</span>
        </div>
        <form onSubmit={saveNote}>
          <label>
            {editingId === null ? "New note" : "Edit note"}
            <textarea
              ref={editorRef}
              rows={3}
              value={draft}
              maxLength={NOTE_LIMIT}
              placeholder="Write a short observation or follow-up reminder"
              aria-describedby="note-hint"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleEditorKeys}
            />
            <span id="note-hint" className="text-xs font-normal text-[#675b51]">
              {draft.length}/{NOTE_LIMIT} characters. Press Ctrl+Enter or Cmd+Enter to save.
            </span>
          </label>
          <button type="submit" className="ws-button" disabled={!draft.trim()}>
            {editingId === null ? "Add note" : "Save changes"}
          </button>
          {editingId !== null && (
            <button type="button" className="ws-button" onClick={resetEditor}>Cancel</button>
          )}
        </form>
        <p role="status" className="sr-only">{status}</p>
        {error && <p role="alert" className="rounded-lg bg-[#ffefdf] p-2 text-sm text-[#8f5022]">{error}</p>}
        {notes.length === 0 && !error && (
          <p className="rounded-xl border border-dashed border-[#ded0bf] p-3 text-sm text-[#675b51]">
            No notes yet. Notes you add here stay on this device.
          </p>
        )}
        {notes.length > 0 && (
          <ul className="grid gap-3">
            {notes.map((note) => (
              <li
                key={note.id}
                className={`rounded-xl border p-3 ${note.id === editingId ? "border-[#c99070] bg-[#f9f3e8]" : "border-[#e8dfd2]"}`}
              >
                <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{note.text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {note.updatedAt && formatTimestamp(note.updatedAt) && (
                    <time dateTime={note.updatedAt} className="mr-auto text-xs text-[#675b51]">
                      Saved {formatTimestamp(note.updatedAt)}
                    </time>
                  )}
                  <button type="button" className="ws-button" aria-label={`Edit note: ${note.text.slice(0, 40)}`} onClick={() => startEditing(note)}>
                    Edit
                  </button>
                  <button type="button" className="ws-button" aria-label={`Delete note: ${note.text.slice(0, 40)}`} onClick={() => deleteNote(note)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
