import { useEffect, useState } from "react";
import { createLocalStore, createSyncQueue } from "../store";
import { App } from "../ui/App";
import { Icon, type IconName } from "../ui/icons";
import { Patients } from "./Patients";
import { PatientProfile } from "./PatientProfile";
import { Visits } from "./Visits";
import { FollowUps } from "./FollowUps";
import { Insights } from "./Insights";
import { Settings } from "./Settings";
import { RegistrationHistory } from "./RegistrationHistory";
import "./workspace.css";

const pages = [
  ["Overview", "overview"], ["Patients", "people"], ["Visits", "calendar"], ["Follow-ups", "clock"],
  ["Registration history", "record"], ["Insights", "chart"], ["Device settings", "settings"],
] as const satisfies readonly (readonly [string, IconName])[];
type Page = (typeof pages)[number][0] | "Voice registration";

const tools = [
  { title: "Patient directory", page: "Patients", detail: "Find and review patient profiles.", icon: "people" },
  { title: "Visit planner", page: "Visits", detail: "Schedule and reschedule home visits.", icon: "calendar" },
  { title: "Follow-up queue", page: "Follow-ups", detail: "Find open and overdue follow-ups.", icon: "clock" },
  { title: "Registration history", page: "Registration history", detail: "Search and export saved records.", icon: "record" },
] as const;

function Overview({ open }: { open: (page: Page) => void }) {
  return (
    <>
      <div className="ws-intro">
        <div><h1>Field overview</h1><p>Manage maternal outreach from first registration to follow-up.</p></div>
        <time className="ws-date"><Icon name="calendar" />{new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date())}</time>
      </div>
      <div className="ws-overview-grid">
        <section className="ws-hero" aria-labelledby="voice-intake-heading">
          <div className="ws-hero-art" aria-hidden="true">
            <div className="ws-voice-disc"><Icon name="waveform" /></div>
          </div>
          <div className="ws-hero-copy">
            <span className="ws-hero-tag"><Icon name="mic" /> Hindi voice intake</span>
            <h2 id="voice-intake-heading">Register by speaking</h2>
            <p>Ask the questions in Hindi, review the captured answers, and save the registration.</p>
            <button type="button" className="ws-hero-action" onClick={() => open("Voice registration")}>Open voice intake <Icon name="arrow" /></button>
          </div>
        </section>
        <section className="ws-card ws-task-panel" aria-labelledby="field-tools">
          <h2 id="field-tools">Field tools</h2>
          <ul className="ws-tool-list">
            {tools.map(({ title, detail, page, icon }) => (
              <li key={page}>
                <button type="button" className="ws-tool" onClick={() => open(page)}>
                  <span className="ws-tool-icon"><Icon name={icon} /></span>
                  <span className="ws-tool-copy"><strong>{title}</strong><span>{detail}</span></span>
                  <Icon name="arrow" className="ws-tool-arrow" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="ws-utility-grid">
        <button type="button" className="ws-card ws-utility" onClick={() => open("Insights")}>
          <span className="ws-tool-icon"><Icon name="chart" /></span>
          <span className="ws-tool-copy"><strong>Outreach insights</strong><span>Review local activity and export the sample report.</span></span>
          <Icon name="arrow" className="ws-tool-arrow" />
        </button>
        <button type="button" className="ws-card ws-utility" onClick={() => open("Device settings")}>
          <span className="ws-tool-icon"><Icon name="settings" /></span>
          <span className="ws-tool-copy"><strong>Check your device</strong><span>Test the microphone and Hindi prompt playback.</span></span>
          <Icon name="arrow" className="ws-tool-arrow" />
        </button>
      </div>
    </>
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
