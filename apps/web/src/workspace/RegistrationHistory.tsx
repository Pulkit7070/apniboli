import { FIELDS, type FieldDef, type FieldId, type FieldValue, type RegistrationRecord } from "@apniboli/core";
import { liveQuery } from "dexie";
import { useEffect, useMemo, useState } from "react";
import { createLocalStore } from "../store/local";

type History =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; records: RegistrationRecord[] };

type ExportStatus = { kind: "idle" } | { kind: "done"; message: string } | { kind: "failed"; message: string };

const FIELD_LABELS: Record<FieldId, string> = {
  full_name: "Full name",
  age: "Age",
  phone: "Mobile number",
  village: "Village",
  is_pregnant: "Currently pregnant",
  lmp_date: "Last menstrual period",
  prior_pregnancies: "Previous pregnancies",
  prior_live_births: "Live births",
  hb_level: "Haemoglobin (g/dL)",
  danger_signs: "Danger signs",
  previous_complications: "Previous complications",
  jsy_bank_account: "Bank account for JSY",
  using_contraception: "Using family planning",
  contraception_method: "Family planning method",
  wants_pregnancy_next_year: "Wants pregnancy next year",
};

const EMPTY = "Not recorded";

function optionLabel(def: FieldDef, id: string) {
  return def.options?.find((option) => option.id === id)?.label.en ?? id;
}

function formatDate(value: string, withTime: boolean) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || EMPTY;
  return withTime
    ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : date.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "UTC" });
}

function formatValue(def: FieldDef, value: FieldValue | undefined) {
  if (!value) return EMPTY;
  switch (value.kind) {
    case "yes_no":
      return value.value ? "Yes" : "No";
    case "choice":
      return optionLabel(def, value.value);
    case "multi_choice":
      return value.value.length === 0 ? "None" : value.value.map((id) => optionLabel(def, id)).join(", ");
    case "date":
      return formatDate(value.value, false);
    case "number":
      return Number.isFinite(value.value) ? String(value.value) : EMPTY;
    case "text":
    case "phone":
      return value.value.trim() || EMPTY;
  }
}

function fieldText(record: RegistrationRecord, id: FieldId) {
  const value = record.fields[id];
  return value ? formatValue(fieldDefFor(id), value) : "";
}

const FIELD_DEFS = new Map(FIELDS.map((def) => [def.id, def]));

function fieldDefFor(id: FieldId): FieldDef {
  return FIELD_DEFS.get(id) ?? { id, kind: "text", question: { hi: "", en: "" }, alwaysConfirm: false };
}

function recordedFields(record: RegistrationRecord) {
  return FIELDS.filter((def) => record.fields[def.id] !== undefined);
}

function matches(record: RegistrationRecord, query: string) {
  const needle = query.trim().toLocaleLowerCase("en-IN");
  if (!needle) return true;
  const digits = needle.replace(/\D/g, "");
  const haystack = [record.id, fieldText(record, "full_name"), fieldText(record, "village")]
    .join(" ")
    .toLocaleLowerCase("en-IN");
  if (haystack.includes(needle)) return true;
  const phone = record.fields.phone?.kind === "phone" ? record.fields.phone.value.replace(/\D/g, "") : "";
  return digits.length >= 3 && phone.includes(digits);
}

function safeFileName(base: string) {
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return cleaned || "registration";
}

function csvCell(value: string) {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

function recordsCsv(records: readonly RegistrationRecord[]) {
  const header = ["Registration ID", "Completed", ...FIELDS.map((def) => FIELD_LABELS[def.id])];
  const rows = records.map((record) => [
    record.id,
    record.capturedAt,
    ...FIELDS.map((def) => fieldText(record, def.id)),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function recordJson(record: RegistrationRecord) {
  return JSON.stringify(record, null, 2);
}

function saveFile(contents: string, type: string, fileName: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function countLabel(count: number) {
  return `${count} ${count === 1 ? "registration" : "registrations"}`;
}

export function RegistrationHistory() {
  const [history, setHistory] = useState<History>({ kind: "loading" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [exportStatus, setExportStatus] = useState<ExportStatus>({ kind: "idle" });

  useEffect(() => {
    const store = createLocalStore();
    const subscription = liveQuery(() => store.listCompletedRegistrations()).subscribe({
      next: (records) => setHistory({ kind: "ready", records }),
      error: () => setHistory({ kind: "error" }),
    });
    return () => {
      subscription.unsubscribe();
      store.close();
    };
  }, [loadAttempt]);

  const records = history.kind === "ready" ? history.records : [];
  const visible = useMemo(() => records.filter((record) => matches(record, query)), [records, query]);
  const selected = visible.find((record) => record.id === selectedId);

  function runExport(label: string, task: () => void) {
    try {
      task();
      setExportStatus({ kind: "done", message: `${label} download started.` });
    } catch {
      setExportStatus({ kind: "failed", message: `Couldn’t export ${label.toLowerCase()}. Try again.` });
    }
  }

  function exportCsv() {
    if (visible.length === 0) {
      setExportStatus({ kind: "failed", message: "No registrations match your search, so there is nothing to export." });
      return;
    }
    runExport(`CSV of ${countLabel(visible.length)}`, () =>
      saveFile(`﻿${recordsCsv(visible)}`, "text/csv;charset=utf-8", `apniboli-registrations-${today()}.csv`));
  }

  function exportJson(record: RegistrationRecord) {
    runExport("JSON", () =>
      saveFile(recordJson(record), "application/json", `${safeFileName(`registration-${record.id}`)}.json`));
  }

  return (
    <section className="ws-card" aria-label="Registration history">
      <h2>Registration history</h2>
      <p>Prototype history for sample registrations completed in this browser. Use sample details only.</p>
      {history.kind === "loading" && <p role="status">Loading registrations…</p>}
      {history.kind === "error" && (
        <>
          <p role="alert">Couldn’t load registrations from this browser.</p>
          <button className="ws-button" type="button" onClick={() => {
            setHistory({ kind: "loading" });
            setLoadAttempt((attempt) => attempt + 1);
          }}>Try again</button>
        </>
      )}
      {history.kind === "ready" && (records.length === 0 ? (
        <p>No completed registrations yet. Complete a sample registration to see it here.</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end", margin: "12px 0" }}>
            <label style={{ display: "grid", gap: 6, flex: "1 1 240px" }}>
              Search registrations
              <input
                className="ws-button"
                type="search"
                placeholder="Name, village, mobile or ID"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <button className="ws-button" type="button" onClick={exportCsv} disabled={visible.length === 0}>
              Export CSV
            </button>
          </div>
          <p role="status" className="ws-muted">
            {query.trim()
              ? `Showing ${visible.length} of ${countLabel(records.length)}.`
              : `${countLabel(records.length)}.`}
            {exportStatus.kind === "done" && ` ${exportStatus.message}`}
          </p>
          {exportStatus.kind === "failed" && <p role="alert">{exportStatus.message}</p>}
          {visible.length === 0 ? (
            <>
              <p>No registrations match “{query.trim()}”.</p>
              <button className="ws-button" type="button" onClick={() => setQuery("")}>Clear search</button>
            </>
          ) : (
            <div className="overflow-x-auto">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Village</th>
                    <th scope="col">Completed</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((record) => (
                    <tr key={record.id}>
                      <td>{fieldText(record, "full_name") || EMPTY}</td>
                      <td>{fieldText(record, "village") || EMPTY}</td>
                      <td><time dateTime={record.capturedAt}>{formatDate(record.capturedAt, true)}</time></td>
                      <td>
                        <button className="ws-button" type="button" aria-expanded={selectedId === record.id}
                          aria-controls={selectedId === record.id ? "registration-details" : undefined}
                          onClick={() => setSelectedId(selectedId === record.id ? null : record.id)}>
                          {selectedId === record.id ? "Hide details" : "View details"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ))}
      {selected && (
        <section id="registration-details" aria-label="Selected sample registration" style={{ marginTop: 16 }}>
          <h3>{fieldText(selected, "full_name") || "Sample registration"}</h3>
          <p className="ws-muted">
            Registration {selected.id} · completed {formatDate(selected.capturedAt, true)}
          </p>
          {recordedFields(selected).length === 0 ? (
            <p>No answers were recorded for this registration.</p>
          ) : (
            <dl style={{ display: "grid", gridTemplateColumns: "minmax(140px, max-content) 1fr", gap: "8px 16px" }}>
              {recordedFields(selected).map((def) => (
                <div key={def.id} style={{ display: "contents" }}>
                  <dt className="ws-muted">{FIELD_LABELS[def.id]}</dt>
                  <dd style={{ margin: 0 }}>{formatValue(def, selected.fields[def.id])}</dd>
                </div>
              ))}
            </dl>
          )}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
            <button className="ws-button" type="button" onClick={() => exportJson(selected)}>Download JSON</button>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary>Raw record</summary>
            <pre className="overflow-x-auto">{recordJson(selected)}</pre>
          </details>
        </section>
      )}
    </section>
  );
}
