import { useEffect, useRef, useState, type FormEvent } from "react";
import { findCorrection, parseIdCard, speechHints, spokenDigits, firstPhone, formSummary, googlePrefillUrl, isGoogleFormLink, parseAnswer, parseGoogleForm, prefillFromProfile, profileFromAnswers, readYesNo, shareLinks, type AnswerValue, type CustomForm, type FormQuestion, type ProfileValues, type QuestionKind } from "@apniboli/core";
import { createSpeaker } from "../audio/speaker";
import { Icon } from "../ui/icons";
import { FORM_TEMPLATES } from "./formTemplates";
import { useHindiDictation } from "./useHindiDictation";
import { kindForKey, schedulePush } from "./cloud";
import { enqueue, flushQueue, loadQueue as loadSubmitQueue, recordSent, submitOne, type QueuedForm } from "./gformQueue";

const FORMS_KEY = "apniboli.forms.v1";
const ENTRIES_KEY = "apniboli.formEntries.v1";
const PEOPLE_KEY = "apniboli.people.v1";

type Answer = { value: AnswerValue; display: string; heard: string; fromProfile?: boolean };
type Entry = { id: string; formId: string; formName: string; summary: string; phone: string | null; savedAt: string };
type View = { kind: "list" } | { kind: "edit"; form: CustomForm; isNew: boolean } | { kind: "run"; form: CustomForm };

const KINDS: { id: QuestionKind; label: string }[] = [
  { id: "text", label: "Text" }, { id: "number", label: "Number" }, { id: "phone", label: "Phone" },
  { id: "yes_no", label: "Yes / No" }, { id: "date", label: "Date" }, { id: "choice", label: "Choice" },
];

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function read<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    const kind = kindForKey(key);
    if (kind) schedulePush(kind);
    return true;
  } catch {
    return false;
  }
}

export const loadForms = () => read<CustomForm>(FORMS_KEY);

function blankQuestion(): FormQuestion {
  return { id: uid("q"), hi: "", en: "", kind: "text", confirm: false };
}

function validate(form: CustomForm): string {
  if (!form.name.trim()) return "Give the form a name.";
  if (!form.questions.length) return "Add at least one question.";
  const index = form.questions.findIndex((q) => !q.hi.trim() && !q.en.trim());
  if (index >= 0) return `Question ${index + 1} needs text in Hindi or English.`;
  const choice = form.questions.findIndex((q) => q.kind === "choice" && (q.options ?? []).filter((o) => o.trim()).length < 2);
  if (choice >= 0) return `Question ${choice + 1} needs at least two options.`;
  const range = form.questions.findIndex((q) => q.kind === "number" && q.min !== undefined && q.max !== undefined && q.min > q.max);
  if (range >= 0) return `Question ${range + 1} has a minimum above its maximum.`;
  return "";
}

function Builder({ initial, isNew, onSave, onCancel }: { initial: CustomForm; isNew: boolean; onSave: (form: CustomForm) => boolean; onCancel: () => void }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const setQuestion = (i: number, patch: Partial<FormQuestion>) =>
    setForm({ ...form, questions: form.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) });
  const move = (i: number, by: number) => {
    const next = [...form.questions];
    const [item] = next.splice(i, 1);
    if (!item) return;
    next.splice(i + by, 0, item);
    setForm({ ...form, questions: next });
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned: CustomForm = {
      ...form,
      name: form.name.trim(),
      questions: form.questions.map((q) => ({ ...q, hi: q.hi.trim(), en: q.en.trim() || q.hi.trim(), options: q.kind === "choice" ? (q.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined })),
    };
    const problem = validate(cleaned);
    setError(problem);
    if (!problem && !onSave(cleaned)) setError("This browser could not save the form.");
  }

  return (
    <form className="field-page forms-builder" onSubmit={submit} noValidate>
      <header className="field-heading">
        <p className="ws-eyebrow">{isNew ? "New form" : "Edit form"}</p>
        <h1>{form.name.trim() || "Untitled form"}</h1>
        <p>Add as many questions as you need. Each one is asked aloud in Hindi and filled by voice or typing.</p>
      </header>
      <section className="ws-card forms-meta">
        <label>Form name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ration card survey" /></label>
        <label>Description<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this form for?" /></label>
      </section>
      <ol className="forms-questions">
        {form.questions.map((q, i) => (
          <li key={q.id} className="ws-card">
            <div className="forms-q-head">
              <span className="forms-q-num">{i + 1}</span>
              <div className="forms-q-tools">
                <button type="button" className="ws-button" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="ws-button" aria-label={`Move question ${i + 1} down`} disabled={i === form.questions.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="ws-button" aria-label={`Remove question ${i + 1}`} onClick={() => setForm({ ...form, questions: form.questions.filter((_, k) => k !== i) })}>Remove</button>
              </div>
            </div>
            <div className="forms-q-grid">
              <label>Question in Hindi<input value={q.hi} onChange={(e) => setQuestion(i, { hi: e.target.value })} placeholder="परिवार में कितने लोग हैं?" /></label>
              <label>Short English label<input value={q.en} onChange={(e) => setQuestion(i, { en: e.target.value })} placeholder="Family members" /></label>
              <label>Answer type
                <select value={q.kind} onChange={(e) => setQuestion(i, { kind: e.target.value as QuestionKind })}>
                  {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                </select>
              </label>
              {q.kind === "number" ? (
                <>
                  <label>Minimum<input type="number" value={q.min ?? ""} onChange={(e) => setQuestion(i, { min: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
                  <label>Maximum<input type="number" value={q.max ?? ""} onChange={(e) => setQuestion(i, { max: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
                </>
              ) : null}
              {q.kind === "choice" ? (
                <label className="forms-wide">Options, separated by commas<input value={(q.options ?? []).join(", ")} onChange={(e) => setQuestion(i, { options: e.target.value.split(",") })} placeholder="गेहूं, धान, गन्ना" /></label>
              ) : null}
              <label className="forms-check"><input type="checkbox" checked={q.confirm} onChange={(e) => setQuestion(i, { confirm: e.target.checked })} /> Read the answer back before saving</label>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="ws-button forms-add" onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}><Icon name="plus" /> Add question</button>
      {error ? <p role="alert" className="forms-error">{error}</p> : null}
      <div className="forms-actions">
        <button type="button" className="ws-button" onClick={onCancel}>Cancel</button>
        <button type="submit" className="desk-shimmer">Save form · {form.questions.length} {form.questions.length === 1 ? "question" : "questions"}</button>
      </div>
    </form>
  );
}

type Person = { id: string; label: string; values: ProfileValues; updatedAt: string };
export const loadPeople = () => read<Person>(PEOPLE_KEY);

function nextOpen(form: CustomForm, answers: Record<string, Answer>, from: number) {
  let i = from;
  while (i < form.questions.length && answers[form.questions[i]!.id]) i++;
  return i;
}

function VoiceStage({ capture, heard, onMic, pending }: { capture: string; heard: string; onMic: () => void; pending: boolean }) {
  const live = capture === "listening";
  return (
    <div className="voice-stage" data-state={capture}>
      <button type="button" className="voice-mic" onClick={onMic} aria-label={capture === "idle" ? (pending ? "Say yes or no" : "Answer by voice") : "Stop listening"}>
        <span className="voice-ring" />
        <span className="voice-ring" />
        <Icon name="mic" className="size-8" />
      </button>
      <div className="voice-copy">
        <strong>{live ? "Listening… speak now" : capture === "transcribing" ? "Writing down what you said…" : capture === "starting" ? "Opening microphone…" : pending ? "Say “haan” or “nahi”, or tap below" : "Tap the mic and answer in Hindi"}</strong>
        <span className="voice-bars" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 7) * 0.09}s` }} />)}</span>
        {heard ? <p className="voice-heard"><span>You said</span>“{heard}”</p> : null}
      </div>
    </div>
  );
}

function Runner({ form, onDone, onSaved }: { form: CustomForm; onDone: () => void; onSaved: () => void }) {
  const [people, setPeople] = useState(loadPeople);
  const [person, setPerson] = useState<Person | null>(null);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [pending, setPending] = useState<Answer | null>(null);
  const [typed, setTyped] = useState("");
  const [heard, setHeard] = useState("");
  const [notice, setNotice] = useState("");
  const [recipientInput, setRecipient] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submit, setSubmit] = useState<{ state: "idle" | "sending" | "sent" | "queued" | "error"; message?: string }>({ state: "idle" });
  const [savedPerson, setSavedPerson] = useState("");
  const [handsFree, setHandsFree] = useState(true);
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const turn = useRef(0);
  const question = form.questions[index];
  const finished = started && index >= form.questions.length;
  const prefillable = people.filter((p) => Object.keys(prefillFromProfile(form.questions, p.values)).length > 0);

  const phoneSplit = useRef<{ stage: "first" | "second"; first: string } | null>(null);

  async function ask(text: string, listen: boolean, hints?: { readonly words?: readonly string[] }) {
    const mine = ++turn.current;
    speaker.current ??= createSpeaker();
    speaker.current.stop();
    const spoken = speaker.current.speak({ text, lang: "hi-IN", purpose: "question" }).catch(() => "none");
    await Promise.race([spoken, new Promise((resolve) => setTimeout(resolve, 7000))]);
    if (listen && mine === turn.current && handsFreeRef.current) void latestDictation.current.record(hints);
  }

  useEffect(() => {
    if (started && question) {
      setHeard("");
      phoneSplit.current = null;
      void ask(question.hi || question.en, true, speechHints(question, false));
    }
  }, [index, started]);
  useEffect(() => () => { turn.current++; speaker.current?.stop(); }, []);

  function begin(chosen: Person | null) {
    const filled: Record<string, Answer> = {};
    if (chosen) for (const [id, v] of Object.entries(prefillFromProfile(form.questions, chosen.values))) filled[id] = { ...v, heard: "", fromProfile: true };
    setPerson(chosen);
    setAnswers(filled);
    setIndex(nextOpen(form, filled, 0));
    setStarted(true);
  }

  function accept(answer: Answer) {
    if (!question) return;
    const next = { ...answers, [question.id]: answer };
    setAnswers(next);
    setPending(null);
    const following = nextOpen(form, next, index + 1);
    setNotice(following >= form.questions.length ? "" : `Saved: ${answer.display}`);
    setIndex(following);
  }

  function hear(text: string) {
    if (!question) return;
    setHeard(text);
    if (pending) {
      const yes = readYesNo(text, true);
      if (yes === true) return accept(pending);
      if (yes === false) {
        setPending(null);
        setNotice("Okay, say the answer again.");
        return void ask(question.hi || question.en, true, speechHints(question, false));
      }
    }
    if (question.kind === "phone" && phoneSplit.current) {
      const digits = spokenDigits(text);
      if (phoneSplit.current.stage === "first") {
        if (digits.length === 5) {
          phoneSplit.current = { stage: "second", first: digits };
          setNotice(`First five: ${digits}. Now say the last five.`);
          return void ask("अब आखिरी पाँच अंक बोलिए।", true, speechHints(question, false));
        }
        setNotice(`Heard ${digits.length} digits (${digits || "none"}). Say exactly the first five. For repeated digits, say "double", like डबल आठ.`);
        return void ask("पहले पाँच अंक फिर से बोलिए। एक जैसे अंक हों तो डबल बोलिए।", true, speechHints(question, false));
      }
      if (digits.length !== 5) {
        setNotice(`Heard ${digits.length} digits (${digits || "none"}). Say exactly the last five. For repeated digits, say "double".`);
        return void ask("आखिरी पाँच अंक फिर से बोलिए।", true, speechHints(question, false));
      }
      const joined = parseAnswer(question, phoneSplit.current.first + digits);
      phoneSplit.current = null;
      if (joined.ok) {
        setPending({ value: joined.value, display: joined.display, heard: text });
        setNotice("");
        return void ask(`${joined.display}। क्या यह सही है?`, true);
      }
      setNotice("That still wasn't 10 digits. Say the whole number again.");
      return void ask(question.hi || question.en, true, speechHints(question, false));
    }
    const parsed = parseAnswer(question, text);
    if (!parsed.ok || /(^|\s)(नहीं|नही|गलत|ग़लत|बदलो|change|galat|actually|असल में)(?=[\s,।]|$)/iu.test(text)) {
      const fix = findCorrection(form.questions, answers, text, question.id);
      if (fix) {
        const target = form.questions.find((q) => q.id === fix.questionId);
        setAnswers((all) => ({ ...all, [fix.questionId]: { value: fix.value, display: fix.display, heard: text } }));
        setNotice(`Changed ${target?.en ?? "the earlier answer"} to ${fix.display}.`);
        return void ask(question.hi || question.en, true);
      }
    }
    if (!parsed.ok && question.kind === "phone") {
      const count = spokenDigits(text).length;
      if (count >= 4 && count <= 9) {
        phoneSplit.current = { stage: "first", first: "" };
        setNotice(`Heard only ${count} digits. Say the number in two parts: the first five digits, then the last five. For repeated digits, say "double", like डबल आठ.`);
        return void ask("नंबर दो हिस्सों में बोलिए। पहले पाँच अंक। एक जैसे अंक हों तो डबल बोलिए।", true, speechHints(question, false));
      }
    }
    if (!parsed.ok) {
      setNotice(`Couldn't use that: ${parsed.reason}. Please try again.`);
      return void (handsFreeRef.current && latestDictation.current.record(speechHints(question, false)));
    }
    const answer = { value: parsed.value, display: parsed.display, heard: text };
    if (question.confirm) {
      setPending(answer);
      setNotice("");
      void ask(`${parsed.display}। क्या यह सही है?`, true);
    } else accept(answer);
  }

  const latestHear = useRef(hear);
  latestHear.current = hear;
  const dictation = useHindiDictation((text) => latestHear.current(text));
  const latestDictation = useRef(dictation);
  latestDictation.current = dictation;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;

  function submitTyped(event: FormEvent) {
    event.preventDefault();
    if (!typed.trim()) return;
    turn.current++;
    dictation.cancel();
    hear(typed);
    setTyped("");
  }

  if (!started) {
    return (
      <div className="field-page">
        <header className="field-heading"><p className="ws-eyebrow">{form.googleFormUrl ? "Google Form" : "Form"}</p><h1>{form.name}</h1><p>{form.questions.length} questions. Choose who this is for, and Apni Boli fills what it already knows.</p></header>
        <section className="ws-card forms-who">
          <h2>Who is this for?</h2>
          {prefillable.length ? (
            <ul className="forms-people">
              {prefillable.map((p) => {
                const known = Object.keys(prefillFromProfile(form.questions, p.values)).length;
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => begin(p)}>
                      <span className="forms-avatar">{p.label.slice(0, 1)}</span>
                      <span><strong>{p.label}</strong><small>{[p.values.phone?.display, p.values.village?.display].filter(Boolean).join(" · ")}</small></span>
                      <em>{known} of {form.questions.length} answers known</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="ws-empty">No saved people match this form yet. After you fill it once, save the details and next time they are filled for you.</p>}
          <button type="button" className="desk-shimmer" onClick={() => begin(null)}><Icon name="plus" /> Someone new</button>
        </section>
      </div>
    );
  }

  if (finished) {
    const recipient = recipientInput ?? firstPhone(form, answers) ?? "";
    const summary = formSummary(form, answers);
    const links = shareLinks(summary, recipient || null);
    const google = googlePrefillUrl(form, answers);
    const fromProfile = Object.values(answers).filter((a) => a.fromProfile).length;
    function save() {
      const entry: Entry = { id: uid("entry"), formId: form.id, formName: form.name, summary, phone: recipient || null, savedAt: new Date().toISOString() };
      if (write(ENTRIES_KEY, [entry, ...read<Entry>(ENTRIES_KEY)].slice(0, 50))) {
        setSaved(true);
        onSaved();
      } else setNotice("This browser could not save the entry.");
    }
    function remember() {
      const values = { ...(person?.values ?? {}), ...profileFromAnswers(form.questions, answers) };
      const label = values.name?.display ?? person?.label ?? "Unnamed person";
      const record: Person = { id: person?.id ?? uid("person"), label, values, updatedAt: new Date().toISOString() };
      const next = [record, ...loadPeople().filter((p) => p.id !== record.id)];
      if (write(PEOPLE_KEY, next)) {
        setPeople(next);
        setPerson(record);
        setSavedPerson(`${label}'s details are saved. Next time, they are filled for you.`);
      } else setNotice("This browser could not save the details.");
    }
    return (
      <div className="field-page">
        <header className="field-heading"><p className="ws-eyebrow">Completed</p><h1>{form.name}</h1><p>{Object.keys(answers).length} of {form.questions.length} answers{fromProfile ? `, ${fromProfile} filled from saved details` : ""}.</p></header>
        <section className="ws-card forms-result">
          <dl>
            {form.questions.map((q) => (
              <div key={q.id} data-profile={answers[q.id]?.fromProfile ? "true" : undefined}><dt>{q.en}{answers[q.id]?.fromProfile ? <span className="forms-badge">Saved</span> : null}</dt><dd>{answers[q.id]?.display ?? "Skipped"}</dd></div>
            ))}
          </dl>
          {google ? (
            <div className="forms-google" data-state={submit.state}>
              <div>
                <strong>{submit.state === "sent" ? "Submitted to Google Forms" : submit.state === "queued" ? "Saved to send when you're online" : "Google Form is ready"}</strong>
                <span>{submit.state === "sent" ? "Google confirmed the response was recorded." : submit.state === "queued" ? "No signal now. It goes out by itself when the phone is back online." : submit.state === "error" ? submit.message : "Every answer is filled in. Submit it from here, or open it to check first."}</span>
              </div>
              <div className="forms-google-actions">
                {submit.state === "sent" || submit.state === "queued" ? null : (
                  <button type="button" className="desk-shimmer" disabled={submit.state === "sending"} onClick={async () => {
                    if (!navigator.onLine) {
                      setSubmit(enqueue({ formName: form.name, person: person?.label ?? String(answers[form.questions[0]?.id ?? ""]?.display ?? ""), url: google }) ? { state: "queued" } : { state: "error", message: "This browser could not save it for later." });
                      return;
                    }
                    setSubmit({ state: "sending" });
                    const result = await submitOne(google);
                    if (result.ok) {
                      recordSent({ formName: form.name, person: person?.label ?? String(answers[form.questions[0]?.id ?? ""]?.display ?? ""), url: google });
                      setSubmit({ state: "sent" });
                    }
                    else if (/No connection/.test(result.error)) setSubmit(enqueue({ formName: form.name, person: person?.label ?? "", url: google }) ? { state: "queued" } : { state: "error", message: result.error });
                    else setSubmit({ state: "error", message: result.error });
                  }}><Icon name="send" /> {submit.state === "sending" ? "Submitting…" : "Submit now"}</button>
                )}
                <a className="desk-ghost" href={google} target="_blank" rel="noreferrer"><Icon name="arrow" /> Open pre-filled form</a>
              </div>
            </div>
          ) : null}
          <label className="forms-recipient">Send to mobile number<input inputMode="tel" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="10 digit number, or leave empty to pick in the app" /></label>
          <div className="forms-share">
            <a className="desk-shimmer forms-wa" href={links.whatsapp} target="_blank" rel="noreferrer"><Icon name="send" /> Send on WhatsApp</a>
            <a className="desk-ghost" href={links.sms}><Icon name="share" /> Send SMS</a>
            <button type="button" className="desk-ghost" onClick={remember}>{person ? "Update saved details" : "Save details for next time"}</button>
            <button type="button" className="desk-ghost" disabled={saved} onClick={save}>{saved ? "Entry saved" : "Save entry"}</button>
          </div>
          <p role="status" className="forms-notice">{savedPerson || notice}</p>
        </section>
        <div className="forms-actions">
          <button type="button" className="ws-button" onClick={onDone}>Back to forms</button>
          <button type="button" className="ws-button" onClick={() => { setStarted(false); setAnswers({}); setIndex(0); setSaved(false); setNotice(""); setSavedPerson(""); setRecipient(null); setSubmit({ state: "idle" }); }}>Fill again</button>
        </div>
      </div>
    );
  }

  if (!question) return null;
  const known = Object.values(answers).filter((a) => a.fromProfile).length;
  return (
    <div className="field-page">
      <header className="field-heading forms-run-head">
        <p className="ws-eyebrow">{form.name}{person ? ` · for ${person.label}` : ""}</p>
        <div className="forms-progress" role="progressbar" aria-valuemin={0} aria-valuemax={form.questions.length} aria-valuenow={Object.keys(answers).length}><i style={{ width: `${(Object.keys(answers).length / form.questions.length) * 100}%` }} /></div>
        <p>Question {index + 1} of {form.questions.length}{known ? ` · ${known} filled from saved details` : ""}</p>
      </header>
      <section className="ws-card forms-ask">
        <h2 lang="hi">{question.hi || question.en}</h2>
        {question.hi && question.en !== question.hi ? <p>{question.en}</p> : null}
        {question.kind === "choice" ? <ol className="forms-options">{(question.options ?? []).map((o) => <li key={o}>{o}</li>)}</ol> : null}
        <VoiceStage capture={dictation.capture} heard={heard} pending={!!pending} onMic={dictation.capture === "idle" ? () => { turn.current++; speaker.current?.stop(); void dictation.record(speechHints(question, !!pending)); } : dictation.cancel} />
        {pending ? (
          <div className="forms-confirm" role="group" aria-label="Confirm answer">
            <p>Heard <strong>{pending.display}</strong>. Is this correct?</p>
            <button type="button" className="desk-shimmer" onClick={() => { dictation.cancel(); accept(pending); }}>Yes, correct</button>
            <button type="button" className="desk-ghost" onClick={() => { dictation.cancel(); setPending(null); void ask(question.hi || question.en, true, speechHints(question, false)); }}>No, change it</button>
          </div>
        ) : null}
        <p role="status" className="forms-notice">{notice}</p>
        {dictation.error ? <p role="alert">{dictation.error}</p> : null}
        <form onSubmit={submitTyped} className="forms-typed">
          <input aria-label="Type the answer" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={pending ? "Or type yes or no" : "Or type the answer"} />
          <button type="submit" className="ws-button" aria-label="Send answer"><Icon name="send" /></button>
        </form>
        <div className="forms-nav">
          <button type="button" className="ws-button" disabled={index === 0} onClick={() => { setPending(null); setIndex(Math.max(0, index - 1)); }}>Back</button>
          <button type="button" className="ws-button" onClick={() => void ask(question.hi || question.en, true, speechHints(question, !!pending))}><Icon name="volume" /> Repeat</button>
          <button type="button" className="ws-button" onClick={() => { setPending(null); setIndex(nextOpen(form, answers, index + 1)); }}>Skip</button>
          <label className="forms-handsfree"><input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} /> Hands-free</label>
        </div>
      </section>
    </div>
  );
}

async function cleanPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(3, Math.max(1, 1800 / bitmap.width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  const gray = new Uint8ClampedArray(px.length / 4);
  for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!;
  const sorted = Array.from(gray).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.02)] ?? 0;
  const hi = sorted[Math.floor(sorted.length * 0.98)] ?? 255;
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < gray.length; i++) {
    const v = Math.max(0, Math.min(255, ((gray[i]! - lo) / range) * 255));
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/png"));
}

function IdScan({ onSaved }: { onSaved: () => void }) {
  const [state, setState] = useState<"idle" | "reading" | "review" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [draft, setDraft] = useState({ name: "", age: "", gender: "", sawId: false });
  const [message, setMessage] = useState("");

  async function read(file: File) {
    setState("reading");
    setProgress(0);
    setMessage("");
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(["eng", "hin"], 1, { logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") setProgress(Math.round(m.progress * 100)); } });
      const cleaned = await cleanPhoto(file).catch(() => null);
      const first = parseIdCard((await worker.recognize(cleaned ?? file)).data.text);
      const second = cleaned && (!first.name || first.age === null || !first.gender) ? parseIdCard((await worker.recognize(file)).data.text) : null;
      await worker.terminate();
      const card = { name: first.name ?? second?.name ?? null, age: first.age ?? second?.age ?? null, gender: first.gender ?? second?.gender ?? null, sawIdNumber: first.sawIdNumber || !!second?.sawIdNumber };
      if (!card.name && !card.age && !card.gender) {
        setState("error");
        setMessage("Couldn't read a name, birth date or gender. Try a sharper photo of the front of the card, flat and in good light.");
        return;
      }
      setDraft({ name: card.name ?? "", age: card.age === null ? "" : String(card.age), gender: card.gender ?? "", sawId: card.sawIdNumber });
      setState("review");
    } catch {
      setState("error");
      setMessage("Card reading needs an internet connection the first time, to download the reader. Try again with signal.");
    }
  }

  function save() {
    const values: ProfileValues = {};
    if (draft.name.trim()) values.name = { value: draft.name.trim(), display: draft.name.trim() };
    const age = Number(draft.age);
    if (draft.age && Number.isFinite(age)) values.age = { value: age, display: String(age) };
    if (draft.gender) values.gender = { value: draft.gender, display: draft.gender };
    const record: Person = { id: uid("person"), label: draft.name.trim() || "Unnamed person", values, updatedAt: new Date().toISOString() };
    if (write(PEOPLE_KEY, [record, ...loadPeople()])) {
      setState("idle");
      setMessage(`${record.label} saved from the card.`);
      onSaved();
    } else setMessage("This browser could not save the details.");
  }

  return (
    <div className="idscan">
      <label className="ws-button idscan-pick">
        <Icon name="plus" /> Scan an ID card
        <input type="file" accept="image/*" capture="environment" aria-label="Photo of an ID card" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
      </label>
      {state === "reading" ? <p role="status" className="forms-notice">Reading the card… {progress}%</p> : null}
      {state === "review" ? (
        <div className="idscan-review">
          <p className="forms-notice">{!draft.name || !draft.age || !draft.gender ? `Couldn't read ${[!draft.name && "the name", !draft.age && "the age", !draft.gender && "the gender"].filter(Boolean).join(" or ")}. Type it in, or retake the photo flat and in good light. ` : "Check what was read, then save. "}{draft.sawId ? "The ID number was seen but is not saved." : ""}</p>
          <label>Name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
          <label>Age<input inputMode="numeric" value={draft.age} onChange={(e) => setDraft({ ...draft, age: e.target.value })} /></label>
          <label>Gender<select value={draft.gender} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}><option value="">Not read</option><option>Male</option><option>Female</option></select></label>
          <div className="forms-actions"><button type="button" className="ws-button" onClick={() => setState("idle")}>Cancel</button><button type="button" className="desk-shimmer" onClick={save}>Save person</button></div>
        </div>
      ) : null}
      {message ? <p role={state === "error" ? "alert" : "status"} className="forms-notice">{message}</p> : null}
    </div>
  );
}

export function Forms({ onMaternal }: { onMaternal: () => void }) {
  const [forms, setForms] = useState(loadForms);
  const [entries, setEntries] = useState(() => read<Entry>(ENTRIES_KEY));
  const [people, setPeople] = useState(loadPeople);
  const [view, setView] = useState<View>({ kind: "list" });
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState("");
  const [queue, setQueue] = useState<QueuedForm[]>(loadSubmitQueue);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const reload = () => { setForms(loadForms()); setPeople(loadPeople()); setEntries(read<Entry>(ENTRIES_KEY)); setQueue(loadSubmitQueue()); };
    window.addEventListener("apniboli-synced", reload);
    return () => window.removeEventListener("apniboli-synced", reload);
  }, []);

  useEffect(() => {
    const refresh = () => { setQueue(loadSubmitQueue()); setOnline(navigator.onLine); };
    window.addEventListener("apniboli-queue", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("apniboli-queue", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);

  function persist(next: CustomForm[]) {
    if (!write(FORMS_KEY, next)) return false;
    setForms(next);
    return true;
  }

  function save(edited: CustomForm) {
    const form = { ...edited, updatedAt: new Date().toISOString() } as CustomForm;
    const exists = forms.some((f) => f.id === form.id);
    if (!persist(exists ? forms.map((f) => (f.id === form.id ? form : f)) : [form, ...forms])) return false;
    setView({ kind: "list" });
    return true;
  }

  async function importLink(event: FormEvent) {
    event.preventDefault();
    setError("");
    setImportNote("");
    if (!isGoogleFormLink(link)) {
      setError("Paste a Google Forms link, like https://forms.gle/… or https://docs.google.com/forms/…");
      return;
    }
    setImporting(true);
    try {
      const response = await fetch(`/api/gform?url=${encodeURIComponent(link.trim())}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : `Import failed (${response.status}).`);
      const { form, skipped } = parseGoogleForm(body.data, body.url);
      if (!form.questions.length) throw new Error("This form has no questions Apni Boli can fill.");
      if (!persist([form, ...forms.filter((f) => f.id !== form.id)])) throw new Error("This browser could not save the form.");
      setLink("");
      setImportNote(`Imported “${form.name}” with ${form.questions.length} questions.${skipped.length ? ` Skipped ${skipped.length} it can't fill: ${skipped.join(", ")}.` : ""}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  if (view.kind === "edit") return <Builder initial={view.form} isNew={view.isNew} onSave={save} onCancel={() => setView({ kind: "list" })} />;
  if (view.kind === "run") return <Runner form={view.form} onDone={() => { setPeople(loadPeople()); setView({ kind: "list" }); }} onSaved={() => setEntries(read<Entry>(ENTRIES_KEY))} />;

  const card = (form: CustomForm, template: boolean) => (
    <li key={form.id} className="ws-card forms-card">
      <span className="forms-chip" data-kind={form.googleFormUrl ? "google" : template ? "template" : "own"}>{form.googleFormUrl ? "Google Form" : template ? "Template" : "Your form"}</span>
      <h3>{form.name}</h3>
      <p>{form.description || "No description."}</p>
      <small>{form.questions.length} questions</small>
      <div className="forms-card-actions">
        <button type="button" className="desk-shimmer" onClick={() => setView({ kind: "run", form })}><Icon name="mic" /> Fill by voice</button>
        {template ? (
          <button type="button" className="ws-button" onClick={() => setView({ kind: "edit", isNew: true, form: { ...form, id: uid("form"), name: `${form.name} (copy)`, questions: form.questions.map((q) => ({ ...q, id: uid("q") })) } })}>Customize</button>
        ) : (
          <>
            {form.googleFormUrl ? null : <button type="button" className="ws-button" onClick={() => setView({ kind: "edit", isNew: false, form })}>Edit</button>}
            <button type="button" className="ws-button" aria-label={`Delete ${form.name}`} onClick={() => persist(forms.filter((f) => f.id !== form.id)) || setError("This browser could not delete the form.")}>Delete</button>
          </>
        )}
      </div>
    </li>
  );

  return (
    <div className="field-page forms-page">
      <header className="field-heading forms-heading">
        <div>
          <h1>Forms</h1>
          <p>Paste a Google Form or build your own. Apni Boli fills what it already knows and asks the rest in Hindi.</p>
        </div>
        <button type="button" className="desk-ghost" onClick={() => setView({ kind: "edit", isNew: true, form: { id: uid("form"), name: "", description: "", questions: [blankQuestion()] } })}><Icon name="plus" /> New form</button>
      </header>
      <form className="ws-card forms-import" onSubmit={importLink}>
        <label htmlFor="gform-link"><strong>Fill a Google Form by voice</strong><span>Paste its link. Apni Boli reads the questions and opens it pre-filled at the end.</span></label>
        <div>
          <input id="gform-link" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://forms.gle/…" />
          <button type="submit" className="desk-shimmer" disabled={importing}>{importing ? "Reading form…" : "Import"}</button>
        </div>
        {importNote ? <p role="status" className="forms-notice">{importNote}</p> : null}
      </form>
      {error ? <p role="alert" className="forms-error">{error}</p> : null}
      <ul className="forms-grid">
        {forms.map((f) => card(f, false))}
        {FORM_TEMPLATES.map((f) => card(f, true))}
        <li className="ws-card forms-card">
          <span className="forms-chip">Health template</span>
          <h3>Maternal registration</h3>
          <p>Optional health intake for ASHA workers, with branching questions and portal sync.</p>
          <small>Up to 15 questions</small>
          <div className="forms-card-actions"><button type="button" className="ws-button" onClick={onMaternal}><Icon name="mic" /> Fill by voice</button></div>
        </li>
      </ul>
      {queue.length ? (
        <section className="ws-card forms-queue" aria-labelledby="queue-title">
          <div className="ws-section-heading">
            <h2 id="queue-title">Google Form submissions</h2>
            {queue.some((q) => q.status === "waiting") ? (
              <button type="button" className="ws-button" disabled={!online} onClick={() => void flushQueue().then(() => setQueue(loadSubmitQueue()))}>{online ? "Send waiting now" : "Waiting for signal"}</button>
            ) : null}
          </div>
          <ul className="field-records">
            {queue.slice(0, 10).map((q) => (
              <li key={q.id}>
                <div><strong>{q.formName}{q.person ? ` · ${q.person}` : ""}</strong><small>{q.status === "sent" ? `Submitted ${new Date(q.sentAt ?? q.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : q.status === "failed" ? q.error : `Saved ${new Date(q.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}, sends when online`}</small></div>
                <div className="field-actions"><span className="forms-status" data-status={q.status}>{q.status === "sent" ? "Submitted" : q.status === "failed" ? "Needs a look" : "Waiting"}</span><a className="ws-button" href={q.url} target="_blank" rel="noreferrer">Open</a></div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="ws-card">
        <h2>Saved people</h2>
        <IdScan onSaved={() => setPeople(loadPeople())} />
        {people.length ? (
          <ul className="field-records">
            {people.map((p) => (
              <li key={p.id}>
                <div><strong>{p.label}</strong><small>{Object.keys(p.values).length} details saved · {[p.values.phone?.display, p.values.village?.display].filter(Boolean).join(" · ")}</small></div>
                <div className="field-actions"><button type="button" className="ws-button" aria-label={`Forget ${p.label}`} onClick={() => { const next = people.filter((x) => x.id !== p.id); if (write(PEOPLE_KEY, next)) setPeople(next); }}>Forget</button></div>
              </li>
            ))}
          </ul>
        ) : <p className="ws-empty">No one saved yet. Finish a form and choose “Save details for next time”.</p>}
      </section>
      <section className="ws-card">
        <h2>Recent entries</h2>
        {entries.length ? (
          <ul className="field-records">
            {entries.slice(0, 8).map((entry) => {
              const links = shareLinks(entry.summary, entry.phone);
              return (
                <li key={entry.id}>
                  <div><strong>{entry.formName}</strong><small>{new Date(entry.savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{entry.phone ? ` · ${entry.phone}` : ""}</small></div>
                  <div className="field-actions">
                    <a className="ws-button" href={links.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
                    <a className="ws-button" href={links.sms}>SMS</a>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="ws-empty">No entries yet. Fill a form and choose Save entry.</p>}
      </section>
    </div>
  );
}
