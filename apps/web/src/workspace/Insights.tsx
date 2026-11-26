import type { RegistrationRecord } from "@apniboli/core";
import { liveQuery } from "dexie";
import { useEffect, useId, useState } from "react";
import { createLocalStore } from "../store/local";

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

type LocalActivity =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; registrations: RegistrationRecord[]; waiting: number };

const dayMs = 24 * 60 * 60 * 1000;

function startOfDay(time: number) {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

function useLocalActivity(attempt: number) {
  const [activity, setActivity] = useState<LocalActivity>({ kind: "loading" });
  useEffect(() => {
    const store = createLocalStore();
    const subscription = liveQuery(async () => {
      const [registrations, outbox] = await Promise.all([
        store.listCompletedRegistrations(),
        store.listOutbox(),
      ]);
      return { registrations, waiting: outbox.length };
    }).subscribe({
      next: (value) => setActivity({ kind: "ready", ...value }),
      error: () => setActivity({ kind: "error" }),
    });
    return () => {
      subscription.unsubscribe();
      store.close();
    };
  }, [attempt]);
  return activity;
}

function LocalActivityCard() {
  const [attempt, setAttempt] = useState(0);
  const activity = useLocalActivity(attempt);
  const today = startOfDay(Date.now());
  const days = Array.from({ length: 7 }, (_, index) => today - (6 - index) * dayMs);
  const counts = new Map(days.map((day) => [day, 0]));
  if (activity.kind === "ready") {
    for (const record of activity.registrations) {
      const day = startOfDay(Date.parse(record.capturedAt));
      if (counts.has(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
    }
  }
  const lastSevenDays = [...counts.values()].reduce((total, count) => total + count, 0);
  const peak = Math.max(1, ...counts.values());
  const latest = activity.kind === "ready" ? activity.registrations[0] : undefined;

  return (
    <section className="ws-card" aria-label="Activity in this browser">
      <p className="ws-eyebrow">Actual local activity</p>
      <h2>Activity in this browser</h2>
      <p>Counted from registrations completed on this device. Nothing here is sample data.</p>
      {activity.kind === "loading" && <p role="status">Loading local activity…</p>}
      {activity.kind === "error" && (
        <>
          <p role="alert">Couldn’t read activity stored in this browser.</p>
          <button type="button" className="ws-button" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </>
      )}
      {activity.kind === "ready" && (
        <>
          <div
            aria-live="polite"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 10rem), 1fr))",
              gap: "1rem",
            }}
          >
            <div>
              <p className="ws-eyebrow">Completed registrations</p>
              <strong style={{ fontSize: "2rem" }}>{activity.registrations.length}</strong>
            </div>
            <div>
              <p className="ws-eyebrow">Last 7 days</p>
              <strong style={{ fontSize: "2rem" }}>{lastSevenDays}</strong>
            </div>
            <div>
              <p className="ws-eyebrow">Waiting to sync</p>
              <strong style={{ fontSize: "2rem" }}>{activity.waiting}</strong>
            </div>
          </div>
          {latest ? (
            <p>
              Last completed{" "}
              <time dateTime={latest.capturedAt}>{new Date(latest.capturedAt).toLocaleString("en-IN")}</time>
            </p>
          ) : (
            <p>No completed registrations yet. Complete a sample registration to see it counted here.</p>
          )}
          <h3>Registrations by day, last 7 days</h3>
          <ul style={{ display: "grid", gap: "0.65rem", listStyle: "none", padding: 0 }}>
            {days.map((day) => {
              const count = counts.get(day) ?? 0;
              const date = new Date(day);
              const iso = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
                .map((part) => String(part).padStart(2, "0"))
                .join("-");
              return (
                <li
                  key={day}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "5rem minmax(0, 1fr) 2.5rem",
                    alignItems: "center",
                    gap: "0.75rem",
                  }}
                >
                  <time dateTime={iso}>
                    {new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </time>
                  <span
                    aria-hidden="true"
                    style={{
                      display: "block",
                      height: "0.65rem",
                      width: `${(count / peak) * 100}%`,
                      borderRadius: "999px",
                      backgroundColor: "currentColor",
                    }}
                  />
                  <span>{count}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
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
        <p>Your real activity on this device comes first. The weekly team figures below are a fictional sample.</p>
      </header>

      <LocalActivityCard />

      <section className="ws-card" aria-label="Fictional sample team report" style={{ display: "grid", gap: "0.75rem" }}>
        <p><span className="ws-chip">Fictional sample</span> These team figures are made up to show the report layout. They do not come from your device or any real outreach.</p>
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
      </section>

      <div
        aria-live="polite"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 12rem), 1fr))",
          gap: "1rem",
        }}
      >
        <div className="ws-card">
          <p className="ws-eyebrow">Completed visits · Fictional sample</p>
          <strong style={{ fontSize: "2rem" }}>{visits}</strong>
        </div>
        <div className="ws-card">
          <p className="ws-eyebrow">New registrations · Fictional sample</p>
          <strong style={{ fontSize: "2rem" }}>{registrations}</strong>
        </div>
      </div>

      <section className="ws-card" aria-label="Fictional sample weekly outreach">
        <h2>Completed visits by week · Fictional sample</h2>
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
          <caption>Weekly outreach totals · Fictional sample</caption>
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
