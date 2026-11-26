import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { createLocalStore, createSyncQueue } from "../store";
import { App } from "../ui/App";
import { Icon, type IconName } from "../ui/icons";
import { Patients } from "./Patients";
import { PatientProfile } from "./PatientProfile";
import { Visits, loadVisits } from "./Visits";
import { FollowUps, duePriority, loadQueue, localDate } from "./FollowUps";
import { Insights } from "./Insights";
import { Settings } from "./Settings";
import { RegistrationHistory } from "./RegistrationHistory";
import "./workspace.css";

const pages = [
  ["Overview", "overview"], ["Patients", "people"], ["Visits", "calendar"], ["Follow-ups", "clock"],
  ["Registration history", "record"], ["Insights", "chart"], ["Device settings", "settings"],
] as const satisfies readonly (readonly [string, IconName])[];
type Page = (typeof pages)[number][0] | "Voice registration";

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function formatDay(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dayLabel.format(date);
}

function useRegistrationCount() {
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const store = createLocalStore();
    const subscription = liveQuery(() => store.listCompletedRegistrations()).subscribe({
      next: (records) => {
        setCount(records.length);
        setError(false);
      },
      error: () => setError(true),
    });
    return () => {
      subscription.unsubscribe();
      store.close();
    };
  }, []);
  return error ? "Unavailable" : count ?? "Loading";
}

function Overview({ open }: { open: (page: Page) => void }) {
  const registered = useRegistrationCount();
  const today = localDate();
  const visits = loadVisits().filter((visit) => visit.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
  const due = loadQueue().filter((item) => item.status === "open" && item.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  const metrics = [
    { label: "Follow-ups due", value: due.length, icon: "clock", page: "Follow-ups" },
    { label: "Planned visits", value: visits.length, icon: "calendar", page: "Visits" },
    { label: "Saved registrations", value: registered, icon: "record", page: "Registration history" },
  ] as const;

  return (
    <div className="ws-dashboard">
      <header className="ws-intro">
        <div><h1>Field overview</h1><p>{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p></div>
        <button type="button" className="ws-primary" onClick={() => open("Voice registration")}><Icon name="plus" /> New registration</button>
      </header>
      <section className="ws-metrics" aria-label="Workspace activity">
        {metrics.map(({ label, value, icon, page }) => (
          <button type="button" className="ws-metric" key={label} onClick={() => open(page)}>
            <span className="ws-metric-label"><Icon name={icon} />{label}</span>
            <span className="ws-metric-bottom"><strong data-value={typeof value}>{value}</strong><Icon name="arrow" /></span>
          </button>
        ))}
      </section>
      <div className="ws-dashboard-grid">
        <section className="ws-card ws-agenda" aria-labelledby="field-queue">
          <div className="ws-section-heading">
            <h2 id="field-queue">Needs attention</h2>
            <button className="ws-text-action" type="button" onClick={() => open("Follow-ups")}>All follow-ups <Icon name="arrow" /></button>
          </div>
          {due.length ? (
            <ul className="ws-agenda-list">
              {due.slice(0, 3).map((item) => (
                <li key={item.id}>
                  <span className="ws-agenda-icon"><Icon name="clock" /></span>
                  <div><strong>{item.title}</strong><span>{formatDay(item.due)}</span></div>
                  <span className="ws-due-chip" data-overdue={item.due < today}>{duePriority(item.due, today)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="ws-empty">No open follow-ups are due.</p>}
          <div className="ws-agenda-divider" />
          <div className="ws-section-heading">
            <h2>Next visit</h2>
            <button className="ws-text-action" type="button" onClick={() => open("Visits")}>Visit planner <Icon name="arrow" /></button>
          </div>
          {visits[0] ? (
            <p className="ws-next-visit"><strong>{visits[0].family}</strong><span>{visits[0].purpose} · {formatDay(visits[0].date)}</span></p>
          ) : <p className="ws-empty">No visits scheduled. Open the planner to add one.</p>}
        </section>
        <div className="ws-dashboard-side">
          <section className="ws-intake-card" aria-labelledby="voice-intake-heading">
            <header><span className="ws-intake-mark"><Icon name="waveform" /></span><span>Hindi voice intake</span></header>
            <h2 id="voice-intake-heading">Register by speaking</h2>
            <p>Ask the questions in Hindi and confirm details as you go.</p>
            <div className="ws-intake-actions">
              <button type="button" className="ws-intake-button" onClick={() => open("Voice registration")}><Icon name="mic" /> Open voice intake</button>
              <a href="?demo">Practice first <Icon name="arrow" /></a>
            </div>
          </section>
          <section className="ws-card ws-shortcuts" aria-label="Workspace shortcuts">
            <button type="button" onClick={() => open("Patients")}><Icon name="people" /><span>Patient directory</span><Icon name="arrow" /></button>
            <button type="button" onClick={() => open("Insights")}><Icon name="chart" /><span>Outreach insights</span><Icon name="arrow" /></button>
            <button type="button" onClick={() => open("Device settings")}><Icon name="settings" /><span>Check your device</span><Icon name="arrow" /></button>
          </section>
        </div>
      </div>
    </div>
  );
}

export function Workspace() {
  const [page, setPage] = useState<Page>(() => (new URLSearchParams(location.search).has("demo") || location.hash === "#intake") ? "Voice registration" : "Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [visitFamily, setVisitFamily] = useState("");
  const intakeOpen = page === "Voice registration";
  const [patient, setPatient] = useState<string | null>(null);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (intakeOpen) return;
    const store = createLocalStore();
    const queue = createSyncQueue(store);
    queue.start();
    return () => {
      queue.stop();
      store.close();
    };
  }, [intakeOpen]);

  function open(next: Page, family = "") {
    history.replaceState(null, "", next === "Voice registration" ? "#intake" : location.pathname);
    setMenuOpen(false);
    setPatient(null);
    setVisitFamily(family);
    setPage(next);
    window.scrollTo(0, 0);
  }

  if (intakeOpen) return <App onBack={() => open("Overview")} onHistory={() => open("Registration history")} />;

  const content = {
    Overview: <Overview open={open} />,
    Patients: patient ? <PatientProfile name={patient} onBack={() => setPatient(null)} onSchedule={() => open("Visits", patient)} /> : <Patients onOpen={setPatient} />,
    Visits: <Visits familyName={visitFamily} />,
    "Follow-ups": <FollowUps />,
    "Registration history": <RegistrationHistory />,
    Insights: <Insights />,
    "Device settings": <Settings />,
  }[page];

  return (
    <div className="ws-layout">
      <a className="ws-skip" href="#workspace-content">Skip to content</a>
      <header className="ws-header">
        <div className="ws-header-inner">
          <button type="button" className="ws-brand" onClick={() => open("Overview")}>
            <span className="ws-brand-mark"><Icon name="waveform" /></span><span><strong>ApniBoli</strong><small>Maternal outreach</small></span>
          </button>
          <div className="ws-header-actions">
            <span className="ws-demo-note">Demo workspace</span>
            <span className="ws-connect" data-online={online}><i />{online ? "Online" : "Offline"}</span>
            <button type="button" className="ws-menu-toggle" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /> Menu</button>
          </div>
        </div>
        <nav className="ws-nav" id="workspace-navigation" aria-label="Workspace" data-open={menuOpen}>
          {pages.map(([item, icon]) => (
            <button type="button" key={item} onClick={() => open(item)} aria-current={page === item ? "page" : undefined}>
              <Icon name={icon} />{item}
            </button>
          ))}
        </nav>
      </header>
      <main className="ws-main" id="workspace-content" tabIndex={-1}>{content}</main>
    </div>
  );
}
