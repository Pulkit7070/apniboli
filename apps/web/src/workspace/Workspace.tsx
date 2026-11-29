import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { createLocalStore, createSyncQueue } from "../store";
import { App } from "../ui/App";
import { Icon, type IconName } from "../ui/icons";
import { Patients } from "./Patients";
import { PatientProfile } from "./PatientProfile";
import { Visits, loadVisits } from "./Visits";
import { FollowUps, duePriority, loadQueue, localDate, persistQueue } from "./FollowUps";
import { Insights } from "./Insights";
import { Settings } from "./Settings";
import { RegistrationHistory } from "./RegistrationHistory";
import { WorkspaceSearch, type SearchTarget } from "./WorkspaceSearch";
import { Account, useAccount } from "./Account";
import { DailyBrief, Handoffs, ScheduleBuilder } from "./FieldWork";
import { Forms } from "./Forms";
import { Report } from "./Report";
import { flushQueue } from "./gformQueue";
import { flushPending, readProfile, syncStatus } from "./cloud";
import { Marquee, Pipeline, Spotlight, Ticker, VoiceOrb, Wordmark } from "../ui/fx";
import "./workspace.css";
import "./desk.css";

const pages = [
  ["Overview", "overview"], ["Forms", "layers"], ["Patients", "people"], ["Visits", "calendar"], ["Follow-ups", "clock"],
  ["Daily brief", "waveform"], ["Handoffs", "record"], ["Schedules", "calendar"], ["Daily report", "share"],
] as const satisfies readonly (readonly [string, IconName])[];
type Page = (typeof pages)[number][0] | "Voice registration" | "Registration history" | "Insights" | "Device settings" | "Account";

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

function Overview({ open, openResult }: { open: (page: Page) => void; openResult: (target: SearchTarget) => void }) {
  const [queue, setQueue] = useState(loadQueue);
  const [resolved, setResolved] = useState<{ id: string; title: string } | null>(null);
  const [storageError, setStorageError] = useState(false);

  function updateFollowUp(id: string, status: "open" | "resolved") {
    const latest = loadQueue();
    const item = latest.find((entry) => entry.id === id);
    if (!item) {
      setQueue(latest);
      setResolved(null);
      return;
    }
    const next = latest.map((entry) => entry.id === id ? { ...entry, status } : entry);
    try {
      persistQueue(next);
      setQueue(next);
      setStorageError(false);
      setResolved(status === "resolved" ? item : null);
    } catch {
      setStorageError(true);
    }
  }

  const registered = useRegistrationCount();
  const today = localDate();
  const visits = loadVisits().filter((visit) => visit.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
  const due = queue.filter((item) => item.status === "open" && item.due <= today).sort((a, b) => a.due.localeCompare(b.due));
  const metrics = [
    { label: "Follow-ups due", value: due.length, icon: "clock", page: "Follow-ups" },
    { label: "Planned visits", value: visits.length, icon: "calendar", page: "Visits" },
    { label: "Saved registrations", value: registered, icon: "record", page: "Registration history" },
  ] as const;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const overdue = due.filter((item) => item.due < today).length;
  const notes = [
    due.length ? `${overdue} overdue, ${due.length - overdue} due today` : "Nothing due today",
    visits[0] ? `Next on ${formatDay(visits[0].date)}` : "No visits planned yet",
    "Stored on this device",
  ];
  const tones = ["amber", "sky", "lime"] as const;

  return (
    <div className="ws-dashboard desk-overview">
      <header className="desk-hero">
        <p className="desk-kicker"><span className="desk-live-dot" />{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
        <h1>{greeting}. <span>Bolo, hum likh lenge.</span></h1>
        <p className="desk-sub">Speak in Hindi. Apni Boli fills any form, Google Forms included, remembers details so nobody repeats them, and reads back what is due.</p>
        <div className="desk-actions">
          <button type="button" className="desk-shimmer" onClick={() => open("Forms")}><Icon name="mic" /> Fill a form by voice <kbd>V</kbd></button>
          <button type="button" className="desk-ghost" onClick={() => open("Daily brief")}><Icon name="volume" /> Hear today's brief</button>
        </div>
      </header>
      <div className="desk-window">
        <div className="desk-window-bar" aria-hidden="true"><i /><i /><i /><span>Field desk</span></div>
        <div className="desk-window-body">
      <WorkspaceSearch open={openResult} queue={queue} />
      <section className="ws-metrics desk-metrics" aria-label="Workspace activity">
        {metrics.map(({ label, value, icon, page }, i) => (
          <Spotlight as="div" key={label} className="desk-metric-wrap" data-tone={tones[i]}>
            <button type="button" className="ws-metric" onClick={() => open(page)}>
              <span className="ws-metric-label"><Icon name={icon} />{label}</span>
              <span className="ws-metric-bottom"><strong data-value={typeof value}><Ticker value={value} /></strong><Icon name="arrow" /></span>
              <span className="desk-metric-note">{notes[i]}</span>
            </button>
          </Spotlight>
        ))}
      </section>
      <div className="ws-dashboard-grid desk-bento">
        <Spotlight as="section" className="ws-card ws-agenda" aria-labelledby="field-queue">
          <div className="ws-section-heading">
            <h2 id="field-queue">Needs attention <span className="desk-count">{due.length}</span></h2>
            <button className="ws-text-action" type="button" onClick={() => open("Follow-ups")}>All follow-ups <Icon name="arrow" /></button>
          </div>
          {due.length ? (
            <ul className="ws-agenda-list">
              {due.slice(0, 3).map((item) => (
                <li key={item.id}>
                  <span className="ws-agenda-icon"><Icon name="clock" /></span>
                  <div><strong>{item.title}</strong><span>{formatDay(item.due)}</span></div>
                  <span className="ws-agenda-actions">
                    <span className="ws-due-chip" data-overdue={item.due < today}>{duePriority(item.due, today)}</span>
                    <button className="ws-button" type="button" aria-label={`Resolve ${item.title}`} onClick={() => updateFollowUp(item.id, "resolved")}>Resolve</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="ws-empty">No open follow-ups are due.</p>}
          {resolved ? (
            <div className="ws-undo">
              <span role="status">Resolved {resolved.title}.</span>
              <button className="ws-text-action" type="button" onClick={() => updateFollowUp(resolved.id, "open")}>Undo</button>
            </div>
          ) : null}
          {storageError ? <p role="alert">The follow-up could not be saved in this browser.</p> : null}
          <div className="ws-agenda-divider" />
          <div className="ws-section-heading">
            <h2>Next visit</h2>
            <button className="ws-text-action" type="button" onClick={() => open("Visits")}>Visit planner <Icon name="arrow" /></button>
          </div>
          {visits[0] ? (
            <p className="ws-next-visit"><strong>{visits[0].family}</strong><span>{visits[0].purpose} · {formatDay(visits[0].date)}</span></p>
          ) : <p className="ws-empty">No visits scheduled. Open the planner to add one.</p>}
        </Spotlight>
        <div className="desk-aside">
          <section className="desk-brief" aria-labelledby="desk-brief-title">
            <VoiceOrb />
            <p className="desk-brief-tag">Daily brief</p>
            <h2 id="desk-brief-title">“Aaj kiske ghar jaana hai?”</h2>
            <p>Ask in Hindi and hear today's visits, village by village.</p>
            <button type="button" onClick={() => open("Daily brief")}>Play my brief <Icon name="arrow" /></button>
          </section>
          <Spotlight as="section" className="ws-card ws-shortcuts" aria-label="Workspace shortcuts">
            <h2>Forms, plans and handoffs</h2>
            <button type="button" onClick={() => open("Forms")}><Icon name="layers" /><span>Build your own form</span><Icon name="arrow" /></button>
            <button type="button" onClick={() => open("Handoffs")}><Icon name="record" /><span>Track a handoff</span><Icon name="arrow" /></button>
            <button type="button" onClick={() => open("Schedules")}><Icon name="calendar" /><span>Build a visit schedule</span><Icon name="arrow" /></button>
          </Spotlight>
        </div>
      </div>
        </div>
      </div>
      <Spotlight as="section" className="ws-card desk-flow" aria-labelledby="desk-flow-title">
        <div className="ws-section-heading">
          <h2 id="desk-flow-title">How a spoken visit becomes a record</h2>
          <span className="desk-badge">Works offline</span>
        </div>
        <Pipeline steps={[
          { label: "Speak", detail: "Hindi or Hinglish, on-device VAD" },
          { label: "Understand", detail: "Names, dates, numbers parsed" },
          { label: "Confirm", detail: "Read back before it saves" },
          { label: "Sync", detail: "Queued until there is signal" },
        ]} />
        <Marquee items={["“Sunita Devi, 24 saal”", "“agle mangalvaar ko visit”", "“BP 120 by 80”", "“referral PHC Barabanki”", "“bachche ka vazan 3.2 kilo”", "“kal phone karna hai”"]} />
      </Spotlight>
    </div>
  );
}

export function Workspace() {
  const [page, setPage] = useState<Page>(() => (new URLSearchParams(location.search).has("demo") || location.hash === "#intake") ? "Voice registration" : "Overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [visitFamily, setVisitFamily] = useState("");
  const [result, setResult] = useState<SearchTarget | null>(null);
  const intakeOpen = page === "Voice registration";
  const [patient, setPatient] = useState<string | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const account = useAccount();
  const [worker, setWorker] = useState(readProfile);
  const [sync, setSync] = useState(syncStatus);

  useEffect(() => {
    const onData = () => setWorker(readProfile());
    const onSync = (e: Event) => setSync((e as CustomEvent).detail);
    window.addEventListener("apniboli-synced", onData);
    window.addEventListener("apniboli-sync", onSync);
    return () => { window.removeEventListener("apniboli-synced", onData); window.removeEventListener("apniboli-sync", onSync); };
  }, []);

  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) { void flushQueue(); flushPending(); }
    };
    if (navigator.onLine) void flushQueue();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === "v" && !intakeOpen) open("Forms");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
    setResult(null);
    setVisitFamily(family);
    setPage(next);
    window.scrollTo(0, 0);
  }

  function focusSearch() {
    if (page !== "Overview") open("Overview");
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".ws-search input")?.focus());
  }

  function openResult(target: SearchTarget) {
    if (target.kind === "patient") {
      open("Patients");
      setPatient(target.name);
      return;
    }
    open(target.kind === "visit" ? "Visits" : "Follow-ups");
    setResult(target);
  }

  if (intakeOpen) return <App onBack={() => open("Overview")} onHistory={() => open("Registration history")} />;

  const content = {
    Overview: <Overview open={open} openResult={openResult} />,
    Patients: patient ? <PatientProfile name={patient} onBack={() => setPatient(null)} onSchedule={() => open("Visits", patient)} /> : <Patients onOpen={setPatient} />,
    Visits: <Visits familyName={visitFamily} visitId={result?.kind === "visit" ? result.id : null} />,
    "Follow-ups": <FollowUps initialQuery={result?.kind === "followUp" ? result.title : ""} />,
    "Registration history": <RegistrationHistory />,
    Insights: <Insights />,
    "Device settings": <Settings />,
    "Daily brief": <DailyBrief />,
    Handoffs: <Handoffs />,
    Schedules: <ScheduleBuilder />,
    Forms: <Forms onMaternal={() => open("Voice registration")} />,
    "Daily report": <Report />,
    Account: <Account {...account} />,
  }[page];

  return (
    <div className="ws-layout" data-overview={page === "Overview"}>
      <a className="ws-skip" href="#workspace-content">Skip to content</a>
      <header className="desk-top">
        <button type="button" className="ws-menu-toggle" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" /> Menu</button>
        <span className="desk-breadcrumb">Workspace <span aria-hidden="true">/</span> {page === "Patients" ? "Contacts" : page}</span>
        <div className="ws-header-actions">
          <span className="ws-connect" data-online={online}><i />{online ? "Online" : "Offline"}</span>
          <button type="button" className="ws-button field-account" onClick={() => open("Account")}>{account.session ? "Account" : "Sign in"}</button>
        </div>
      </header>
      <aside className="desk-sidebar" data-open={menuOpen}>
        <button type="button" className="ws-brand" aria-label="Apni Boli home" onClick={() => open("Overview")}>
          <Wordmark />
        </button>
        <button type="button" className="desk-command" onClick={focusSearch}><span>Search workspace</span><kbd>⌘K</kbd></button>
        <nav className="ws-nav" id="workspace-navigation" aria-label="Workspace">
          <div className="desk-nav-group">
            {pages.map(([item, icon]) => (
              <button type="button" key={item} onClick={() => open(item)} aria-current={page === item ? "page" : undefined}>
                <Icon name={icon} />{item === "Patients" ? "Contacts" : item}
              </button>
            ))}
          </div>
          <div className="desk-nav-group">
            {([["Registration history", "record"], ["Insights", "chart"], ["Device settings", "settings"]] as const).map(([item, icon]) => (
              <button type="button" key={item} onClick={() => open(item)} aria-current={page === item ? "page" : undefined}><Icon name={icon} />{item}</button>
            ))}
          </div>
        </nav>
        <button type="button" className="desk-sidebar-foot" onClick={() => open("Account")}>
          <span className="desk-avatar">{account.session ? (worker?.name || account.session.user.email || "?").slice(0, 2).toUpperCase() : "?"}</span>
          <span>
            <strong>{account.session ? worker?.name || "Field worker" : "Not signed in"}</strong>
            <small>{account.session ? `${worker?.block ? `${worker.block} · ` : ""}${sync === "syncing" ? "Syncing…" : sync === "offline" ? "Offline" : sync === "error" ? "Sync failed" : "Synced"}` : "Sign in to sync across phones"}</small>
          </span>
        </button>
      </aside>
      <main className="ws-main" id="workspace-content" tabIndex={-1}>{content}</main>
    </div>
  );
}
