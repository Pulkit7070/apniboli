import type { RegistrationRecord } from "@apniboli/core";
import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { createLocalStore } from "../store/local";

type History =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; records: RegistrationRecord[] };

function recordJson(record: RegistrationRecord) {
  return JSON.stringify(record, null, 2);
}

function downloadRecord(record: RegistrationRecord) {
  const blob = new Blob([recordJson(record)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${record.id}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function RegistrationHistory() {
  const [history, setHistory] = useState<History>({ kind: "loading" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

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

  const selected = history.kind === "ready"
    ? history.records.find((record) => record.id === selectedId)
    : undefined;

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
      {history.kind === "ready" && (history.records.length === 0 ? (
        <p>No completed registrations yet. Complete a sample registration to see it here.</p>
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
              {history.records.map((record) => (
                <tr key={record.id}>
                  <td>{record.fields.full_name?.value ?? "—"}</td>
                  <td>{record.fields.village?.value ?? "—"}</td>
                  <td><time dateTime={record.capturedAt}>{new Date(record.capturedAt).toLocaleString("en-IN")}</time></td>
                  <td>
                    <button className="ws-button" type="button" aria-expanded={selectedId === record.id}
                      onClick={() => setSelectedId(selectedId === record.id ? null : record.id)}>
                      {selectedId === record.id ? "Hide details" : "Inspect"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {selected && (
        <section aria-label="Selected sample registration">
          <h3>Sample registration {selected.id}</h3>
          <button className="ws-button" type="button" onClick={() => downloadRecord(selected)}>Download JSON</button>
          <pre className="overflow-x-auto">{recordJson(selected)}</pre>
        </section>
      )}
    </section>
  );
}
