import { useState, type FormEvent } from "react";

type VisitStatus = "upcoming" | "completed";

interface Visit {
  id: string;
  family: string;
  date: string;
  purpose: string;
  status: VisitStatus;
}

const storageKey = "apniboli.workspace.visits.v1";

function isVisit(value: unknown): value is Visit {
  return typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "family" in value && typeof value.family === "string" &&
    "date" in value && typeof value.date === "string" &&
    "purpose" in value && typeof value.purpose === "string" &&
    "status" in value && (value.status === "upcoming" || value.status === "completed");
}

export function loadVisits(): Visit[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isVisit) : [];
  } catch {
    return [];
  }
}

export function Visits({ familyName = "" }: { familyName?: string } = {}) {
  const [visits, setVisits] = useState(loadVisits);
  const [filter, setFilter] = useState<VisitStatus>("upcoming");
  const [storageError, setStorageError] = useState(false);
  const visibleVisits = visits.filter((visit) => visit.status === filter)
    .sort((first, second) => first.date.localeCompare(second.date));

  function saveVisits(next: Visit[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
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
    if (!family || !date || !purpose) return;

    saveVisits([...visits, { id: crypto.randomUUID(), family, date, purpose, status: "upcoming" }]);
    setFilter("upcoming");
    form.reset();
  }

  return (
    <section className="ws-card" aria-label="Visit planner">
      <p className="ws-eyebrow">Maternal outreach</p>
      <h2>Visit planner</h2>
      <p>Schedule home visits and follow-ups using fictional family details.</p>

      <form onSubmit={addVisit}>
        <label>Family name <input name="family" defaultValue={familyName} placeholder="e.g. Maya Rao" required pattern=".*\S.*" /></label>
        <label>Visit date <input name="date" type="date" required /></label>
        <label>Purpose <input name="purpose" placeholder="e.g. Postnatal follow-up" required pattern=".*\S.*" /></label>
        <button className="ws-button" type="submit">Add visit</button>
      </form>
      {storageError && <p role="alert">Browser storage is unavailable. Changes may be lost when you reload.</p>}

      <div role="group" aria-label="Filter visits">
        <button className="ws-button" type="button" aria-pressed={filter === "upcoming"}
          onClick={() => setFilter("upcoming")}>Upcoming</button>
        <button className="ws-button" type="button" aria-pressed={filter === "completed"}
          onClick={() => setFilter("completed")}>Completed</button>
      </div>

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
                <td><time dateTime={visit.date}>{visit.date}</time></td>
                <td>{visit.purpose}</td>
                <td>
                  {visit.status === "completed" ? (
                    <span className="ws-chip">Completed</span>
                  ) : (
                    <button className="ws-button" type="button"
                      aria-label={`Mark visit for ${visit.family} on ${visit.date} complete`}
                      onClick={() => saveVisits(visits.map((item) =>
                        item.id === visit.id ? { ...item, status: "completed" } : item
                      ))}>
                      Mark complete
                    </button>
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
