import { useEffect, useState } from "react";
import { createLocalStore, createSyncQueue } from "../store";
import { App } from "../ui/App";
import { Icon } from "../ui/icons";
import { Patients } from "./Patients";
import { PatientProfile } from "./PatientProfile";
import { Visits } from "./Visits";
import { FollowUps } from "./FollowUps";
import { Insights } from "./Insights";
import { Settings } from "./Settings";
import { RegistrationHistory } from "./RegistrationHistory";
import "./workspace.css";

const pages = [
  ["Overview", "◈"], ["Patients", "◎"], ["Visits", "▦"], ["Follow-ups", "◷"],
  ["Registration history", "▤"], ["Insights", "▥"], ["Device settings", "⚙"],
] as const;
type Page = (typeof pages)[number][0] | "Voice registration";

const actions = [
  { title: "Patient directory", page: "Patients", detail: "Find families by name, area, or care stage.", color: "mint", symbol: "◎" },
  { title: "Visit planner", page: "Visits", detail: "Schedule and track visits in the field.", color: "peach", symbol: "▦" },
  { title: "Follow-up queue", page: "Follow-ups", detail: "See what’s due and close the loop.", color: "lilac", symbol: "◷" },
  { title: "Registration history", page: "Registration history", detail: "Review and export completed registrations.", color: "blue", symbol: "▤" },
] as const;

function Overview({ open }: { open: (page: Page) => void }) {
  return (
    <>
      <div className="ws-intro">
        <div><h1>Field overview</h1><p>Manage registrations, home visits, and follow-ups.</p></div>
        <span className="ws-date">{new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(new Date())}</span>
      </div>
      <section className="ws-hero">
        <div className="ws-hero-copy">
          <span className="ws-hero-tag"><i /> Voice intake</span>
          <h2>Maternal care,
            <em>in her own words.</em></h2>
          <p>Register a patient in Hindi, then review her record and plan the next visit.</p>
          <button type="button" className="ws-hero-action" onClick={() => open("Voice registration")}><Icon name="mic" /> Open voice intake <span aria-hidden="true">↗</span></button>
        </div>
        <div className="ws-hero-art" aria-hidden="true">
          <div className="ws-voice-disc">
            <div className="ws-wave">{[12, 21, 34, 19, 47, 64, 44, 31, 21, 12, 7].map((height, index) => <i key={index} style={{ height }} />)}</div>
          </div>
        </div>
      </section>
      <section aria-labelledby="field-tools">
        <div className="ws-section-title"><h2 id="field-tools">Field tools</h2><button className="ws-link" onClick={() => open("Insights")}>View insights <span aria-hidden="true">↗</span></button></div>
        <div className="ws-tool-grid">
          {actions.map(({ title, detail, page, color, symbol }) => (
            <button type="button" className="ws-tool" key={page} onClick={() => open(page)}>
              <span className={`ws-tool-icon ws-${color}`} aria-hidden="true">{symbol}</span><span className="ws-tool-arrow" aria-hidden="true">↗</span>
              <strong>{title}</strong><span className="ws-tool-detail">{detail}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="ws-card ws-ready">
        <span className="ws-tool-icon ws-mint" aria-hidden="true">✓</span>
        <div><h2>Check your device</h2><p>Test microphone input and Hindi prompt playback before a visit.</p></div>
        <button type="button" className="ws-button" onClick={() => open("Device settings")}>Run device check</button>
      </section>
    </>
  );
}

export function Workspace() {
  const [page, setPage] = useState<Page>(() => (new URLSearchParams(location.search).has("demo") || location.hash === "#intake") ? "Voice registration" : "Overview");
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
      <aside className="ws-sidebar">
        <button type="button" className="ws-brand" onClick={() => open("Overview")}>
          <span className="ws-brand-mark"><Icon name="mic" /></span><span><strong>ApniBoli</strong><small>Maternal outreach</small></span>
        </button>
        <nav aria-label="Workspace">
          {pages.map(([item, glyph]) => <button type="button" key={item} onClick={() => open(item)} aria-current={page === item ? "page" : undefined}><span aria-hidden="true">{glyph}</span>{item}</button>)}
        </nav>
        <div className="ws-sidebar-note"><span aria-hidden="true">◇</span><div><strong>Demo workspace</strong><small>Use fictional patient details.</small></div></div>
      </aside>
      <div className="ws-stage">
        <header className="ws-top"><p>Workspace <span aria-hidden="true">/</span> <strong>{page}</strong></p><span className="ws-connect" data-online={online}><i />{online ? "Online" : "Offline"}</span></header>
        <main className="ws-main" id="workspace-content" tabIndex={-1}>{content}</main>
      </div>
    </div>
  );
}
