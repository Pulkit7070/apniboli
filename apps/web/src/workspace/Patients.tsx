import { useState } from "react";

const stages = ["First trimester", "Second trimester", "Third trimester", "Postpartum"] as const;
type Stage = (typeof stages)[number];

type Patient = {
  name: string;
  area: string;
  stage: Stage;
  followUp: string;
};

const patients: Patient[] = [
  { name: "Asha Verma", area: "Rajapur", stage: "Third trimester", followUp: "2026-11-27" },
  { name: "Farida Ansari", area: "Nawabganj", stage: "Postpartum", followUp: "2026-11-28" },
  { name: "Kavita Yadav", area: "Rajapur", stage: "Second trimester", followUp: "2026-12-01" },
  { name: "Meena Kumari", area: "Shivpur", stage: "First trimester", followUp: "2026-12-03" },
  { name: "Nisha Patel", area: "Shivpur", stage: "Third trimester", followUp: "2026-11-30" },
  { name: "Saira Khan", area: "Nawabganj", stage: "Second trimester", followUp: "2026-12-04" },
];

const followUpFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function Patients({ onOpen }: { onOpen: (name: string) => void }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<Stage | "All stages">("All stages");
  const [sort, setSort] = useState<"followUp" | "name">("followUp");
  const search = query.trim().toLowerCase();

  const visiblePatients = patients
    .filter((patient) =>
      (stage === "All stages" || patient.stage === stage) &&
      `${patient.name} ${patient.area}`.toLowerCase().includes(search),
    )
    .sort((a, b) => a[sort].localeCompare(b[sort]) || a.name.localeCompare(b.name));

  return (
    <section aria-labelledby="patients-heading">
      <header style={{ marginBottom: 24 }}>
        <p className="ws-eyebrow">Maternal outreach</p>
        <h1 id="patients-heading">Patients</h1>
        <p>Find patient records and see when each follow-up is due.</p>
      </header>

      <div className="ws-card">
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 6, flex: "1 1 220px" }}>
            Search patients
            <input
              className="ws-button"
              type="search"
              placeholder="Name or area"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            Stage
            <select
              className="ws-button"
              value={stage}
              onChange={(event) => {
                const value = event.target.value;
                setStage(stages.find((option) => option === value) ?? "All stages");
              }}
            >
              <option>All stages</option>
              {stages.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            Sort by
            <select
              className="ws-button"
              value={sort}
              onChange={(event) => setSort(event.target.value === "name" ? "name" : "followUp")}
            >
              <option value="followUp">Next follow-up</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </label>
        </div>

        <p role="status">{visiblePatients.length} of {patients.length} patients</p>
        {visiblePatients.length === 0 ? (
          <div style={{ paddingBlock: 24, textAlign: "center" }}>
            <strong>No patients found</strong>
            <p>Try a different name or area, or clear the stage filter.</p>
            <button
              className="ws-button"
              type="button"
              onClick={() => {
                setQuery("");
                setStage("All stages");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ws-table" aria-label="Maternal outreach patients">
              <thead>
                <tr>
                  <th scope="col">Patient</th>
                  <th scope="col">Area</th>
                  <th scope="col">Stage</th>
                  <th scope="col">Next follow-up</th>
                  <th scope="col">Record</th>
                </tr>
              </thead>
              <tbody>
                {visiblePatients.map((patient) => (
                  <tr key={patient.name}>
                    <td><strong>{patient.name}</strong></td>
                    <td>{patient.area}</td>
                    <td><span className="ws-chip">{patient.stage}</span></td>
                    <td>
                      <time dateTime={patient.followUp}>
                        {followUpFormat.format(new Date(patient.followUp))}
                      </time>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ws-button"
                        aria-label={`View details for ${patient.name}`}
                        onClick={() => onOpen(patient.name)}
                      >
                        View details <span aria-hidden="true">→</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
