import { useState } from "react";
import { shareLinks } from "@apniboli/core";
import { Icon } from "../ui/icons";
import { loadHandoffs } from "./FieldWork";
import { localDate } from "./FollowUps";
import { loadVisits } from "./Visits";
import { loadPeople } from "./Forms";
import { loadQueue as loadSubmitQueue } from "./gformQueue";

const SUPERVISOR_KEY = "apniboli.supervisor.v1";

function readEntries(): { formName: string; savedAt: string }[] {
  try {
    const value = JSON.parse(localStorage.getItem("apniboli.formEntries.v1") ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function readSupervisor() {
  try {
    return localStorage.getItem(SUPERVISOR_KEY) ?? "";
  } catch {
    return "";
  }
}

export function Report() {
  const [supervisor, setSupervisor] = useState(readSupervisor);
  const today = localDate();
  const isToday = (iso?: string) => {
    if (!iso) return false;
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === today;
  };
  const entries = readEntries().filter((e) => isToday(e.savedAt));
  const submissions = loadSubmitQueue();
  const sentToday = submissions.filter((q) => q.status === "sent" && isToday(q.sentAt));
  const waiting = submissions.filter((q) => q.status === "waiting");
  const needsLook = submissions.filter((q) => q.status === "failed");
  const handoffs = loadHandoffs();
  const openHandoffs = handoffs.filter((h) => h.stage !== "Closed");
  const visits = loadVisits();
  const dueVisits = visits.filter((v) => v.status === "upcoming" && v.date <= today);
  const completedVisits = visits.filter((v) => v.status === "completed");
  const people = loadPeople();
  const formNames = [...new Set([...entries.map((e) => e.formName), ...sentToday.map((q) => q.formName)])];

  const lines = [
    `*Apni Boli daily report, ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date())}*`,
    `Forms saved today: ${entries.length}`,
    `Google Forms submitted today: ${sentToday.length}`,
    waiting.length ? `Waiting for signal: ${waiting.length}` : null,
    needsLook.length ? `Need a look: ${needsLook.length}` : null,
    formNames.length ? `Forms: ${formNames.join(", ")}` : null,
    `Visits due or overdue: ${dueVisits.length}, completed so far: ${completedVisits.length}`,
    `Open handoffs: ${openHandoffs.length}${openHandoffs.length ? ` (${openHandoffs.slice(0, 3).map((h) => `${h.contact} → ${h.destination}`).join("; ")})` : ""}`,
    `People with saved details: ${people.length}`,
    "",
    "Sent from Apni Boli",
  ].filter((line): line is string => line !== null);
  const text = lines.join("\n");
  const links = shareLinks(text, supervisor || null);

  function saveSupervisor(value: string) {
    setSupervisor(value);
    try { localStorage.setItem(SUPERVISOR_KEY, value); } catch {}
  }

  const tiles = [
    { label: "Forms saved today", value: entries.length },
    { label: "Google Forms submitted", value: sentToday.length },
    { label: "Waiting for signal", value: waiting.length },
    { label: "Visits due", value: dueVisits.length },
    { label: "Open handoffs", value: openHandoffs.length },
    { label: "People saved", value: people.length },
  ];

  return (
    <div className="field-page">
      <header className="field-heading">
        <p className="ws-eyebrow">Daily report</p>
        <h1>Today's work, ready for your supervisor</h1>
        <p>Counts come from this phone. Send them on WhatsApp or SMS at the end of the day.</p>
      </header>
      <section className="report-tiles" aria-label="Today's numbers">
        {tiles.map((t) => <div key={t.label} className="ws-card report-tile"><span>{t.label}</span><strong>{t.value}</strong></div>)}
      </section>
      <section className="ws-card forms-result">
        <label className="forms-recipient" htmlFor="supervisor-number">Supervisor's mobile number<input id="supervisor-number" inputMode="tel" value={supervisor} onChange={(e) => saveSupervisor(e.target.value)} placeholder="10 digit number" /></label>
        <div className="forms-share">
          <a className="desk-shimmer forms-wa" href={links.whatsapp} target="_blank" rel="noreferrer"><Icon name="send" /> Send on WhatsApp</a>
          <a className="desk-ghost" href={links.sms}><Icon name="share" /> Send SMS</a>
        </div>
        <pre className="forms-preview">{text}</pre>
      </section>
    </div>
  );
}
