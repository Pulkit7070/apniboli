import { useState } from "react";
import { Icon } from "../ui/icons";
import { loadQueue } from "./FollowUps";
import { patients } from "./Patients";
import { loadVisits } from "./Visits";

export type SearchTarget =
  | { kind: "patient"; name: string }
  | { kind: "visit"; id: string }
  | { kind: "followUp"; title: string };

export function WorkspaceSearch({ open, queue }: {
  open: (target: SearchTarget) => void;
  queue: ReturnType<typeof loadQueue>;
}) {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = (value: string) => terms.every((term) => value.toLowerCase().includes(term));
  const results: Array<{ key: string; label: string; detail: string; target: SearchTarget }> = [];

  if (terms.length) {
    for (const patient of patients) {
      const detail = `${patient.area} · ${patient.stage}`;
      if (matches(`${patient.name} ${detail}`)) {
        results.push({ key: `patient-${patient.name}`, label: patient.name, detail: `Patient · ${detail}`, target: { kind: "patient", name: patient.name } });
      }
    }
    for (const visit of loadVisits()) {
      if (matches(`${visit.family} ${visit.purpose} ${visit.date}`)) {
        results.push({ key: `visit-${visit.id}`, label: visit.family, detail: `Visit · ${visit.purpose} · ${visit.date}`, target: { kind: "visit", id: visit.id } });
      }
    }
    for (const item of queue) {
      if (matches(`${item.title} ${item.status} ${item.due}`)) {
        results.push({ key: `follow-up-${item.id}`, label: item.title, detail: `Follow-up · ${item.status} · ${item.due}`, target: { kind: "followUp", title: item.title } });
      }
    }
  }

  return (
    <section className="ws-card ws-search" aria-labelledby="workspace-search-heading">
      <h2 id="workspace-search-heading">Workspace search</h2>
      <input type="search" className="ws-button" aria-labelledby="workspace-search-heading"
        placeholder="Search names, visit purposes or follow-ups" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      {terms.length ? (
        <>
          <p role="status">{results.length ? `${results.length} ${results.length === 1 ? "result" : "results"}` : "No matches found."}
            {results.length > 8 ? " Showing the first 8. Narrow your search to see more." : ""}
          </p>
          <ul className="ws-search-results">
            {results.slice(0, 8).map(({ key, label, detail, target }) => (
              <li key={key}>
                <button type="button" onClick={() => open(target)}>
                  <span><strong>{label}</strong><small>{detail}</small></span><Icon name="arrow" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
