import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../ui/icons";
import { localDate } from "./FollowUps";
import { loadVisits, persistVisits, type Visit } from "./Visits";
import { useHindiDictation } from "./useHindiDictation";

function Dictate({ label, accept }: { label: string; accept: (text: string) => void }) {
  const { capture, status, error, record, cancel } = useHindiDictation(accept);
  return (
    <div className="field-voice">
      <button type="button" className="ws-button" onClick={capture === "idle" ? () => void record() : cancel}>
        <Icon name="mic" /> {capture === "idle" ? label : "Cancel recording"}
      </button>
      <span role="status">{status}</span>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function DailyBrief() {
  const [visits, setVisits] = useState(loadVisits);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const today = localDate();
  const due = visits.filter((visit) => visit.status === "upcoming" && visit.date <= today)
    .sort((a, b) => (a.area ?? "").localeCompare(b.area ?? "") || a.date.localeCompare(b.date));
  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  function speak() {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      setNotice("Speech playback is unavailable. Your agenda is below.");
      return;
    }
    const message = due.length
      ? due.map((visit) => `${visit.area ?? "Area unspecified"}. ${visit.family}. ${visit.purpose}.`).join(" ")
      : "You have no visits due today.";
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "en-IN";
    utterance.onerror = () => setNotice("Speech playback is unavailable. Your agenda is below.");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setNotice(due.length ? `Reading ${due.length} due visits.` : message);
  }

  function update(id: string, action: "completed" | "retry") {
    const tomorrow = localDate(1);
    const latest = loadVisits();
    const visit = latest.find((entry) => entry.id === id && entry.status === "upcoming");
    if (!visit) return;
    if (action === "retry" && latest.some((entry) => entry.id !== id && entry.family.trim().toLowerCase() === visit.family.trim().toLowerCase() && entry.date === tomorrow && entry.status === "upcoming")) {
      setError("This contact already has a visit tomorrow. Choose a different date in the visit planner.");
      return;
    }
    const updated: Visit = action === "completed" ? { ...visit, status: "completed" } : { ...visit, date: tomorrow, rescheduledFrom: visit.date };
    try {
      const next = latest.map((entry) => entry.id === id ? updated : entry);
      persistVisits(next);
      setVisits(next);
      setError("");
      setNotice(action === "completed" ? "Visit completed." : "Visit moved to tomorrow.");
    } catch { setError("This browser could not save the visit."); }
  }

  return <div className="field-page">
    <header className="field-heading"><h1>Daily visit brief</h1><p>Review upcoming and overdue visits, grouped by area.</p></header>
    <section className="ws-card">
      <h2>Due today or earlier</h2>
      <p>Ask in Hindi, for example “आज किससे मिलना है?”</p>
      <Dictate label="Ask about today’s visits" accept={(text) => {
        if (/आज|किस|मिल|सूची|दौरा/.test(text)) speak();
        else setNotice(`Heard “${text}”. Try asking about today’s visits, or choose Read aloud.`);
      }} />
      <button className="ws-button" type="button" onClick={speak}>Read aloud</button>
      <p role="status">{notice}</p>
      {error && <p role="alert">{error}</p>}
      {due.length ? <ul className="field-records">{due.map((visit) => <li key={visit.id}>
        <div><small>{visit.area || "Area unspecified"} · {visit.date}</small><strong>{visit.family}</strong><p>{visit.purpose}</p></div>
        <div className="field-actions">
          <button className="ws-button" type="button" onClick={() => update(visit.id, "completed")}>Complete visit</button>
          <button className="ws-button" type="button" onClick={() => update(visit.id, "retry")}>Retry tomorrow</button>
        </div>
      </li>)}</ul> : <p>No visits are due. Use Schedule builder to plan a visit.</p>}
    </section>
  </div>;
}

const handoffKey = "apniboli.field.handoffs.v1";
const stages = ["Assigned", "Acknowledged", "Reached destination", "Closed"] as const;
type Stage = (typeof stages)[number];
type Handoff = { id: string; contact: string; owner: string; destination: string; note: string; stage: Stage };
function isHandoff(value: unknown): value is Handoff {
  return typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "contact" in value && typeof value.contact === "string" &&
    "owner" in value && typeof value.owner === "string" &&
    "destination" in value && typeof value.destination === "string" &&
    "note" in value && typeof value.note === "string" &&
    "stage" in value && stages.some((stage) => stage === value.stage);
}
export function loadHandoffs(): Handoff[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(handoffKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isHandoff) : [];
  } catch { return []; }
}

export function Handoffs() {
  const [items, setItems] = useState(loadHandoffs);
  const [showClosed, setShowClosed] = useState(false);
  const visible = items.filter((item) => (item.stage === "Closed") === showClosed);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function save(next: Handoff[], message: string) {
    try {
      localStorage.setItem(handoffKey, JSON.stringify(next));
      setItems(next);
      setError("");
      setNotice(message);
      return true;
    } catch {
      setError("This browser could not save the handoff.");
      return false;
    }
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const contact = String(data.get("contact")).trim();
    const owner = String(data.get("owner")).trim();
    const destination = String(data.get("destination")).trim();
    if (!contact || !owner || !destination || !note.trim() || note.length > 240) {
      setError("Enter a contact, an assignee, a destination and a note of up to 240 characters.");
      return;
    }
    if (save([...loadHandoffs(), { id: crypto.randomUUID(), contact, owner, destination, note: note.trim(), stage: "Assigned" }], "Handoff saved on this device.")) {
      setNote("");
      form.reset();
    }
  }

  return <div className="field-page">
    <header className="field-heading"><h1>Handoffs</h1><p>Track a referral, service request or case transfer. Updates are recorded on this device.</p></header>
    <section className="ws-card">
      <h2>New handoff</h2>
      <form onSubmit={add} className="handoff-form">
        <label>Contact<input name="contact" required maxLength={80} /></label>
        <label>Assignee<input name="owner" required maxLength={80} /></label>
        <label>Destination<input name="destination" required maxLength={80} /></label>
        <label className="handoff-note">Handoff note<textarea required rows={3} maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Type or dictate the note in Hindi" /></label>
        <div className="handoff-actions">
          <Dictate label="Dictate handoff note" accept={setNote} />
          <button className="ws-button" type="submit">Save handoff</button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <p role="status">{notice}</p>
    </section>
    <section className="ws-card">
      <h2>Handoff tracker</h2>
      <div className="field-actions ws-segmented" role="group" aria-label="Filter handoffs">
        <button type="button" className="ws-button" aria-pressed={!showClosed} onClick={() => setShowClosed(false)}>Open</button>
        <button type="button" className="ws-button" aria-pressed={showClosed} onClick={() => setShowClosed(true)}>Closed</button>
      </div>
      {visible.length ? <ul className="field-records">{visible.map((item) => {
        const next = stages[stages.indexOf(item.stage) + 1];
        return <li key={item.id}>
          <div><small>{item.owner} · {item.destination}</small><strong>{item.contact}</strong><p>{item.note}</p></div>
          <div className="field-actions"><span className="ws-chip">{item.stage}</span>{next && <button className="ws-button" type="button" onClick={() => save(loadHandoffs().map((entry) => entry.id === item.id && entry.stage === item.stage ? { ...entry, stage: next } : entry), `Handoff status updated to ${next}.`)}>Mark {next.toLowerCase()}</button>}</div>
        </li>;
      })}</ul> : <p>{showClosed ? "No closed handoffs." : "No open handoffs."}</p>}
    </section>
  </div>;
}

const schedulePresets = {
  "Weekly check-ins": [0, 7, 14, 21],
  "Service onboarding": [0, 2, 7],
  "Newborn outreach example": [3, 7, 14, 21, 28, 42],
};
type Preset = keyof typeof schedulePresets;
function dateOffset(anchor: string, offset: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return "";
  const value = new Date(`${anchor}T12:00:00Z`);
  if (Number.isNaN(value.getTime()) || value.toISOString().slice(0, 10) !== anchor) return "";
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export function ScheduleBuilder() {
  const [preset, setPreset] = useState<Preset>("Weekly check-ins");
  const [anchor, setAnchor] = useState(localDate);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const dates = schedulePresets[preset].map((offset, index) => edits[index] ?? dateOffset(anchor, offset));
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const today = localDate();
    const data = new FormData(event.currentTarget);
    const family = String(data.get("contact")).trim();
    const area = String(data.get("area")).trim();
    const existing = loadVisits();
    if (!family || !area || dates.some((date) => !dateOffset(date, 0) || date < today) || new Set(dates).size !== dates.length) {
      setError("Enter a contact and area, then choose a different current or future date for every visit.");
      return;
    }
    if (existing.some((visit) => visit.status === "upcoming" && visit.family.toLowerCase() === family.toLowerCase() && dates.includes(visit.date))) {
      setError("A planned visit already exists for this contact on one of these dates.");
      return;
    }
    try {
      persistVisits([...existing, ...dates.map((date, index): Visit => ({
        id: crypto.randomUUID(), family, area, date, purpose: `${preset} · visit ${index + 1}`, status: "upcoming",
      }))]);
      setNotice(`${dates.length} visits added to the visit planner.`);
      setError("");
    } catch { setError("This browser could not save the schedule."); }
  }

  return <div className="field-page">
    <header className="field-heading"><h1>Schedule builder</h1><p>Create several visits from one confirmed start date.</p></header>
    <section className="ws-card">
      <form onSubmit={save}>
        <label>Contact<input name="contact" required maxLength={80} /></label>
        <label>Village or area<input name="area" required maxLength={80} /></label>
        <label>Schedule template<select value={preset} onChange={(event) => {
          const choice = Object.keys(schedulePresets).find((key): key is Preset => key === event.target.value);
          if (choice) { setPreset(choice); setEdits({}); setNotice(""); }
        }}>{Object.keys(schedulePresets).map((key) => <option key={key}>{key}</option>)}</select></label>
        <label>Confirmed start date<input type="date" required value={anchor} onChange={(event) => { setAnchor(event.target.value); setEdits({}); setNotice(""); }} /></label>
        {preset === "Newborn outreach example" && <p>Illustrative schedule. Confirm the visit dates with the responsible health worker.</p>}
        <fieldset className="field-dates"><legend>Review and adjust dates</legend>{dates.map((date, index) =>
          <label key={index}>Visit {index + 1}<input aria-label={`Visit ${index + 1} date`} type="date" min={localDate()} required value={date} onChange={(event) => setEdits({ ...edits, [index]: event.target.value })} /></label>,
        )}</fieldset>
        <button className="ws-button" type="submit">Save schedule</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <p role="status">{notice}</p>
    </section>
  </div>;
}
