import { useId, useRef, useState } from "react";

const stages = ["First trimester", "Second trimester", "Third trimester", "Postpartum"] as const;
type Stage = (typeof stages)[number];
type StageFilter = Stage | "All stages";

type Patient = {
  name: string;
  area: string;
  stage: Stage;
  followUp: string;
};

export const patients: readonly Patient[] = [
  { name: "Asha Verma", area: "Rajapur", stage: "Third trimester", followUp: "2026-11-27" },
  { name: "Farida Ansari", area: "Nawabganj", stage: "Postpartum", followUp: "2026-11-28" },
  { name: "Kavita Yadav", area: "Rajapur", stage: "Second trimester", followUp: "2026-12-01" },
  { name: "Meena Kumari", area: "Shivpur", stage: "First trimester", followUp: "2026-12-03" },
  { name: "Nisha Patel", area: "Shivpur", stage: "Third trimester", followUp: "2026-11-30" },
  { name: "Saira Khan", area: "Nawabganj", stage: "Second trimester", followUp: "2026-12-04" },
];

const followUpFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dayMs = 86_400_000;

function daysUntil(isoDate: string) {
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(isoDate) - todayUtc) / dayMs);
}

function dueLabel(days: number) {
  if (days < -1) return { text: `Overdue by ${-days} days`, tone: "bg-red-50 text-red-800" };
  if (days === -1) return { text: "Overdue by 1 day", tone: "bg-red-50 text-red-800" };
  if (days === 0) return { text: "Due today", tone: "bg-amber-50 text-amber-800" };
  if (days === 1) return { text: "Due tomorrow", tone: "bg-amber-50 text-amber-800" };
  return { text: `In ${days} days`, tone: "bg-emerald-50 text-emerald-800" };
}

function matchesSearch(patient: Patient, search: string) {
  if (!search) return true;
  const haystack = `${patient.name} ${patient.area} ${patient.stage}`.toLowerCase();
  return search.split(/\s+/).every((term) => haystack.includes(term));
}

function DueDate({ iso }: { iso: string }) {
  const due = dueLabel(daysUntil(iso));
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <time dateTime={iso}>{followUpFormat.format(new Date(iso))}</time>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${due.tone}`}>{due.text}</span>
    </span>
  );
}

export function Patients({ onOpen }: { onOpen: (name: string) => void }) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("All stages");
  const [sort, setSort] = useState<"followUp" | "name">("followUp");
  const searchRef = useRef<HTMLInputElement>(null);
  const searchHintId = useId();
  const search = query.trim().toLowerCase();

  const searchMatches = patients.filter((patient) => matchesSearch(patient, search));
  const stageCount = (option: StageFilter) =>
    option === "All stages" ? searchMatches.length : searchMatches.filter((patient) => patient.stage === option).length;

  const visiblePatients = searchMatches
    .filter((patient) => stage === "All stages" || patient.stage === stage)
    .sort((a, b) => a[sort].localeCompare(b[sort]) || a.name.localeCompare(b.name));

  const filtered = search !== "" || stage !== "All stages";

  const clearSearch = () => {
    setQuery("");
    searchRef.current?.focus();
  };

  const clearAll = () => {
    setQuery("");
    setStage("All stages");
    searchRef.current?.focus();
  };

  const summary = [
    `Showing ${visiblePatients.length} of ${patients.length} patients`,
    search ? `matching "${query.trim()}"` : "",
    stage !== "All stages" ? `in ${stage.toLowerCase()}` : "",
  ].filter(Boolean).join(" ");

  return (
    <section aria-labelledby="patients-heading">
      <header className="mb-6">
        <p className="ws-eyebrow">Maternal outreach</p>
        <h1 id="patients-heading">Patients</h1>
        <p>Find patient records and see when each follow-up is due.</p>
      </header>

      <div className="ws-card">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="grid gap-1.5">
            Search patients
            <span className="relative block">
              <input
                ref={searchRef}
                className="ws-button w-full font-medium [&::-webkit-search-cancel-button]:hidden"
                style={{ paddingLeft: 36, paddingRight: 44 }}
                type="search"
                inputMode="search"
                autoComplete="off"
                enterKeyHint="search"
                placeholder="Name, area or stage"
                aria-describedby={searchHintId}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && query) {
                    event.preventDefault();
                    setQuery("");
                  }
                }}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-[var(--ws-muted)]">
                ⌕
              </span>
              {query && (
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-[9px] text-lg text-[var(--ws-muted)] hover:text-[var(--ws-text)]"
                  aria-label="Clear search"
                  onClick={clearSearch}
                >
                  ×
                </button>
              )}
            </span>
            <span id={searchHintId} className="text-xs font-normal text-[var(--ws-muted)]">
              Try "Rajapur" or "postpartum". Press Esc to clear.
            </span>
          </label>
          <label className="grid gap-1.5 sm:self-start">
            Sort by
            <select
              className="ws-button w-full sm:w-auto"
              value={sort}
              onChange={(event) => setSort(event.target.value === "name" ? "name" : "followUp")}
            >
              <option value="followUp">Next follow-up</option>
              <option value="name">Name (A to Z)</option>
            </select>
          </label>
        </div>

        <div
          role="group"
          aria-label="Filter by stage"
          className="mt-4"
        >
          {(["All stages", ...stages] as const).map((option) => (
            <button
              key={option}
              type="button"
              className="ws-button inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
              style={{ fontSize: 14 }}
              aria-pressed={stage === option}
              onClick={() => setStage(option)}
            >
              {option}
              <span className="rounded-full bg-[#f8ecdf] px-1.5 text-xs text-[#773018]">{stageCount(option)}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ws-line)] pt-4 text-sm">
          <p role="status" aria-live="polite" className="text-[var(--ws-muted)]">{summary}</p>
          {filtered && visiblePatients.length > 0 && (
            <button type="button" className="ws-link" onClick={clearAll}>
              Clear filters
            </button>
          )}
        </div>

        {visiblePatients.length === 0 ? (
          <div className="mt-4 grid justify-items-center gap-3 rounded-xl border border-dashed border-[var(--ws-line)] bg-[#fcf8f0] px-4 py-10 text-center">
            <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-[#f8ecdf] text-2xl text-[#773018]">
              ◎
            </span>
            <h2 className="text-lg">
              {search ? `No patients match "${query.trim()}"` : `No patients in ${stage.toLowerCase()}`}
            </h2>
            <p className="max-w-sm text-sm text-[var(--ws-muted)]">
              {search && stage !== "All stages" && searchMatches.length > 0
                ? `${searchMatches.length} ${searchMatches.length === 1 ? "patient matches" : "patients match"} in other stages.`
                : search
                  ? "Check the spelling, or search by village or care stage instead."
                  : "Nobody on this list is at this stage right now."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {search && stage !== "All stages" && searchMatches.length > 0 && (
                <button type="button" className="ws-button" onClick={() => setStage("All stages")}>
                  Search all stages
                </button>
              )}
              {search && (
                <button type="button" className="ws-button" onClick={clearSearch}>
                  Clear search
                </button>
              )}
              {(stage !== "All stages" || !search) && (
                <button type="button" className="ws-button" onClick={clearAll}>
                  Show all patients
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:hidden" aria-label="Maternal outreach patients">
              {visiblePatients.map((patient) => (
                <li key={patient.name} className="grid gap-3 rounded-xl border border-[var(--ws-line)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <strong className="block truncate text-base">{patient.name}</strong>
                      <span className="text-sm text-[var(--ws-muted)]">{patient.area}</span>
                    </div>
                    <span className="ws-chip shrink-0">{patient.stage}</span>
                  </div>
                  <div className="text-sm">
                    <span className="block text-xs font-semibold text-[var(--ws-muted)]">Next follow-up</span>
                    <DueDate iso={patient.followUp} />
                  </div>
                  <button
                    type="button"
                    className="ws-button w-full"
                    aria-label={`View details for ${patient.name}`}
                    onClick={() => onOpen(patient.name)}
                  >
                    View details <span aria-hidden="true">→</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-2 hidden lg:block">
              <table className="ws-table" aria-label="Maternal outreach patients">
                <thead>
                  <tr>
                    <th scope="col">Patient</th>
                    <th scope="col">Area</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Next follow-up</th>
                    <th scope="col"><span className="sr-only">Record</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePatients.map((patient) => (
                    <tr key={patient.name} className="hover:bg-[#fcf8f0]">
                      <td><strong>{patient.name}</strong></td>
                      <td>{patient.area}</td>
                      <td><span className="ws-chip">{patient.stage}</span></td>
                      <td><DueDate iso={patient.followUp} /></td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="ws-button whitespace-nowrap"
                          aria-label={`View details for ${patient.name}`}
                          onClick={() => onOpen(patient.name)}
                        >
                          View details <span aria-hidden="true">→</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
