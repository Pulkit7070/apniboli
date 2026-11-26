import { useId, useState } from "react";

const sampleWeeks = [
  { start: "2026-10-05", visits: 18, registrations: 8 },
  { start: "2026-10-12", visits: 23, registrations: 11 },
  { start: "2026-10-19", visits: 19, registrations: 9 },
  { start: "2026-10-26", visits: 28, registrations: 13 },
  { start: "2026-11-02", visits: 25, registrations: 12 },
  { start: "2026-11-09", visits: 32, registrations: 16 },
  { start: "2026-11-16", visits: 37, registrations: 18 },
  { start: "2026-11-23", visits: 41, registrations: 20 },
];

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

type SampleWeek = (typeof sampleWeeks)[number];

function downloadSampleCsv(weeks: SampleWeek[]) {
  const csv = [
    "week_start,completed_visits,new_registrations,data_source",
    ...weeks.map(({ start, visits, registrations }) =>
      [start, visits, registrations, "Fictional sample"].join(","),
    ),
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "apniboli-sample-insights.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Insights() {
  const [weekCount, setWeekCount] = useState(4);
  const rangeId = useId();
  const weeks = sampleWeeks.slice(-weekCount);
  const visits = weeks.reduce((total, week) => total + week.visits, 0);
  const registrations = weeks.reduce((total, week) => total + week.registrations, 0);

  return (
    <section aria-label="Insights" style={{ display: "grid", gap: "1rem" }}>
      <header className="ws-card">
        <p className="ws-eyebrow">Outreach reporting</p>
        <h1>Insights</h1>
        <p><span className="ws-chip">Sample data</span> All figures are fictional.</p>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
          <label htmlFor={rangeId}>Date range</label>
          <select
            id={rangeId}
            className="ws-button"
            value={weekCount}
            onChange={(event) => setWeekCount(Number(event.currentTarget.value))}
          >
            <option value={2}>16–29 November 2026</option>
            <option value={4}>2–29 November 2026</option>
            <option value={8}>5 October–29 November 2026</option>
          </select>
          <button type="button" className="ws-button" onClick={() => downloadSampleCsv(weeks)}>
            Download sample CSV
          </button>
        </div>
      </header>

      <div
        aria-live="polite"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 12rem), 1fr))",
          gap: "1rem",
        }}
      >
        <div className="ws-card">
          <p className="ws-eyebrow">Completed visits</p>
          <strong style={{ fontSize: "2rem" }}>{visits}</strong>
        </div>
        <div className="ws-card">
          <p className="ws-eyebrow">New registrations</p>
          <strong style={{ fontSize: "2rem" }}>{registrations}</strong>
        </div>
      </div>

      <section className="ws-card" aria-label="Weekly outreach">
        <h2>Completed visits by week</h2>
        <ul style={{ display: "grid", gap: "0.65rem", listStyle: "none", padding: 0 }}>
          {weeks.map((week) => (
            <li
              key={week.start}
              style={{
                display: "grid",
                gridTemplateColumns: "5rem minmax(0, 1fr) 2.5rem",
                alignItems: "center",
                gap: "0.75rem",
              }}
            >
              <time dateTime={week.start}>{dateFormat.format(new Date(week.start))}</time>
              <span
                aria-hidden="true"
                style={{
                  display: "block",
                  height: "0.65rem",
                  width: `${(week.visits / 50) * 100}%`,
                  borderRadius: "999px",
                  backgroundColor: "currentColor",
                }}
              />
              <span>{week.visits}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="ws-card" style={{ overflowX: "auto" }}>
        <table className="ws-table" style={{ width: "100%" }}>
          <caption>Weekly outreach totals · Sample data</caption>
          <thead>
            <tr>
              <th scope="col">Week starting</th>
              <th scope="col">Completed visits</th>
              <th scope="col">New registrations</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.start}>
                <th scope="row">
                  <time dateTime={week.start}>{dateFormat.format(new Date(week.start))}</time>
                </th>
                <td>{week.visits}</td>
                <td>{week.registrations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
