import { useState, type FormEvent } from "react";

type VisitStatus = "upcoming" | "completed";

export interface Visit {
  id: string;
  family: string;
  date: string;
  purpose: string;
  status: VisitStatus;
  rescheduledFrom?: string;
  area?: string;
}

const storageKey = "apniboli.workspace.visits.v1";
const maxTextLength = 80;

function isVisit(value: unknown): value is Visit {
  return typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "family" in value && typeof value.family === "string" &&
    "date" in value && typeof value.date === "string" &&
    "purpose" in value && typeof value.purpose === "string" &&
    "status" in value && (value.status === "upcoming" || value.status === "completed") &&
    (!("area" in value) || typeof value.area === "string") &&
    (!("rescheduledFrom" in value) || value.rescheduledFrom === undefined ||
      typeof value.rescheduledFrom === "string");
}

export function loadVisits(): Visit[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isVisit) : [];
  } catch {
    return [];
  }
}

export function persistVisits(visits: Visit[]) {
  localStorage.setItem(storageKey, JSON.stringify(visits));
}

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isCalendarDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

function dateProblem(date: string) {
  if (!date) return "Choose a visit date.";
  if (!isCalendarDate(date)) return "Enter a valid visit date.";
  if (date < todayIso()) return "Visit date cannot be in the past.";
  return "";
}

function clashes(visits: Visit[], family: string, date: string, ignoreId?: string) {
  const key = family.toLocaleLowerCase();
  return visits.some((visit) => visit.id !== ignoreId && visit.status === "upcoming" &&
    visit.date === date && visit.family.trim().toLocaleLowerCase() === key);
}

export function Visits({ familyName = "", visitId }: { familyName?: string; visitId?: string | null } = {}) {
  const [visits, setVisits] = useState(loadVisits);
  const [filter, setFilter] = useState<VisitStatus>(() => visits.find((visit) => visit.id === visitId)?.status ?? "upcoming");
  const [focusedVisit, setFocusedVisit] = useState(visitId);
  const [storageError, setStorageError] = useState(false);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<{ id: string; date: string; error: string } | null>(null);
  const [notice, setNotice] = useState("");
  const today = todayIso();
  const visibleVisits = visits.filter((visit) => visit.status === filter && (!focusedVisit || visit.id === focusedVisit))
    .sort((first, second) => first.date.localeCompare(second.date));

  function saveVisits(next: Visit[]) {
    try {
      persistVisits(next);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
    setVisits(next);
  }

  function addVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const family = String(data.get("family") ?? "").trim();
    const date = String(data.get("date") ?? "");
    const purpose = String(data.get("purpose") ?? "").trim();
    const problem = !family ? "Enter a family name." :
      family.length > maxTextLength ? `Family name must be ${maxTextLength} characters or fewer.` :
      dateProblem(date) ||
      (!purpose ? "Enter the purpose of the visit." :
      purpose.length > maxTextLength ? `Purpose must be ${maxTextLength} characters or fewer.` :
      clashes(visits, family, date) ? `${family} already has an upcoming visit on ${date}.` : "");
    if (problem) {
      setFormError(problem);
      setNotice("");
      return;
    }

    saveVisits([...visits, { id: crypto.randomUUID(), family, date, purpose, status: "upcoming" }]);
    setFormError("");
    setNotice(`Visit for ${family} scheduled on ${date}.`);
    setFilter("upcoming");
    setFocusedVisit(null);
    form.reset();
  }

  function reschedule(event: FormEvent<HTMLFormElement>, visit: Visit) {
    event.preventDefault();
    if (!editing) return;
    const date = editing.date;
    const problem = dateProblem(date) ||
      (date === visit.date ? "Choose a different date to reschedule." :
      clashes(visits, visit.family.trim(), date, visit.id) ? `${visit.family} already has an upcoming visit on ${date}.` : "");
    if (problem) {
      setEditing({ ...editing, error: problem });
      return;
    }

    saveVisits(visits.map((item) => item.id === visit.id
      ? { ...item, date, rescheduledFrom: item.rescheduledFrom ?? item.date }
      : item));
    setEditing(null);
    setFormError("");
    setNotice(`Visit for ${visit.family} moved from ${visit.date} to ${date}.`);
  }

  return (
    <section className="ws-card" aria-label="Visit planner">
      <p className="ws-eyebrow">Field visits</p>
      <h2>Visit planner</h2>
      <p>Plan home visits and follow-ups for anyone you work with.</p>

      <form onSubmit={addVisit} noValidate aria-describedby={formError ? "visit-form-error" : undefined}>
        <label>Family name <input name="family" defaultValue={familyName} placeholder="e.g. Maya Rao" required
          maxLength={maxTextLength} pattern=".*\S.*" /></label>
        <label>Visit date <input name="date" type="date" min={today} required /></label>
        <label>Purpose <input name="purpose" placeholder="e.g. Postnatal follow-up" required
          maxLength={maxTextLength} pattern=".*\S.*" /></label>
        <button className="ws-button" type="submit">Add visit</button>
        {formError && <p id="visit-form-error" role="alert">{formError}</p>}
      </form>
      {storageError && <p role="alert">Browser storage is unavailable. Changes may be lost when you reload.</p>}
      <p role="status" aria-live="polite">{notice}</p>

      <div role="group" aria-label="Filter visits" className="ws-segmented">
        <button className="ws-button" type="button" aria-pressed={filter === "upcoming"}
          onClick={() => { setFocusedVisit(null); setFilter("upcoming"); }}>Upcoming</button>
        <button className="ws-button" type="button" aria-pressed={filter === "completed"}
          onClick={() => { setFocusedVisit(null); setFilter("completed"); }}>Completed</button>
      </div>

      {focusedVisit ? <button className="ws-button" type="button" onClick={() => setFocusedVisit(null)}>Show all visits</button> : null}
      {visibleVisits.length === 0 ? (
        <p role="status">
          {filter === "upcoming"
            ? "No upcoming visits. Use the form above to schedule one."
            : "No completed visits. Mark an upcoming visit complete to see it here."}
        </p>
      ) : (
        <table className="ws-table">
          <thead>
            <tr>
              <th scope="col">Family</th>
              <th scope="col">Visit date</th>
              <th scope="col">Purpose</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {visibleVisits.map((visit) => (
              <tr key={visit.id}>
                <th scope="row">{visit.family}</th>
                <td>
                  <time dateTime={visit.date}>{visit.date}</time>
                  {visit.rescheduledFrom && visit.rescheduledFrom !== visit.date && (
                    <> <span className="ws-chip">Rescheduled from {visit.rescheduledFrom}</span></>
                  )}
                </td>
                <td>{visit.purpose}</td>
                <td>
                  {visit.status === "completed" ? (
                    <span className="ws-chip">Completed</span>
                  ) : editing?.id === visit.id ? (
                    <form onSubmit={(event) => reschedule(event, visit)} noValidate
                      aria-label={`Reschedule visit for ${visit.family}`}>
                      <label>New date <input type="date" min={today} value={editing.date} required
                        aria-invalid={editing.error ? true : undefined}
                        aria-describedby={editing.error ? `reschedule-error-${visit.id}` : undefined}
                        onChange={(event) => setEditing({ ...editing, date: event.target.value, error: "" })} /></label>
                      <button className="ws-button" type="submit">Save date</button>
                      <button className="ws-button" type="button" onClick={() => setEditing(null)}>Cancel</button>
                      {editing.error && <p id={`reschedule-error-${visit.id}`} role="alert">{editing.error}</p>}
                    </form>
                  ) : (
                    <>
                      <button className="ws-button" type="button"
                        aria-label={`Mark visit for ${visit.family} on ${visit.date} complete`}
                        onClick={() => {
                          saveVisits(visits.map((item) =>
                            item.id === visit.id ? { ...item, status: "completed" } : item
                          ));
                          setNotice(`Visit for ${visit.family} on ${visit.date} marked complete.`);
                        }}>
                        Mark complete
                      </button>
                      <button className="ws-button" type="button"
                        aria-label={`Reschedule visit for ${visit.family} on ${visit.date}`}
                        onClick={() => {
                          setEditing({ id: visit.id, date: visit.date, error: "" });
                          setFormError("");
                        }}>
                        Reschedule
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
