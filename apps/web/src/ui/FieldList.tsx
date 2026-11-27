import { useEffect, useRef, useState } from "react";
import { FIELDS, type CapturedField, type FieldDef, type FieldId, type FormState } from "@apniboli/core";
import { CONFIDENCE_LABELS, FIELD_LABELS, confidenceLevel, correctionHint, formatValue, type ConfidenceLevel } from "./format";
import { Icon } from "./icons";

interface Group {
  readonly key: string;
  readonly title: string;
  readonly condition: string | null;
  readonly fields: readonly FieldDef[];
}

const GROUPS: readonly Group[] = [
  { key: "basic", title: "Basic details", condition: null, fields: FIELDS.filter((f) => !f.showIf) },
  {
    key: "pregnant",
    title: "Pregnancy",
    condition: "If currently pregnant",
    fields: FIELDS.filter((f) => f.showIf?.field === "is_pregnant" && f.showIf.equals === true),
  },
  {
    key: "planning",
    title: "Family planning",
    condition: "If not pregnant",
    fields: FIELDS.filter((f) => (f.showIf?.field === "is_pregnant" && f.showIf.equals === false) || f.showIf?.field === "using_contraception"),
  },
];

const MARKER_STYLE: Record<ConfidenceLevel, { readonly dots: number; readonly tone: string }> = {
  confirmed: { dots: 3, tone: "text-ok" },
  high: { dots: 3, tone: "text-brand" },
  medium: { dots: 2, tone: "text-warn" },
  low: { dots: 1, tone: "text-bad" },
};

function ConfidenceMarker({ captured }: { readonly captured: CapturedField }) {
  const level = confidenceLevel(captured);
  const { dots, tone } = MARKER_STYLE[level];
  const label = CONFIDENCE_LABELS[level];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${tone}`}>
      {level === "confirmed" ? (
        <span className="grid size-5 place-items-center rounded-full bg-ok text-white">
          <Icon name="check" className="size-3.5" />
        </span>
      ) : (
        <span className="flex gap-0.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`size-2 rounded-full ${i < dots ? "bg-current" : "bg-line"}`} />
          ))}
        </span>
      )}
      <span>{label.en}</span>
    </span>
  );
}

function Chip({ tone, icon, label }: { readonly tone: string; readonly icon: "clock" | "mic"; readonly label: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      <Icon name={icon} className="size-3.5" />
      {label}
    </span>
  );
}

interface CardProps {
  readonly def: FieldDef;
  readonly state: FormState;
  readonly hintOpen: boolean;
  readonly onToggle: () => void;
  readonly live: boolean;
}

function FieldCard({ def, state, hintOpen, onToggle, live }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const label = FIELD_LABELS[def.id];
  const pending = state.pendingConfirm?.field === def.id ? state.pendingConfirm.candidate : null;
  const captured = state.answers[def.id];
  const shown = pending ?? captured;
  const value = shown ? formatValue(def.id, shown.value) : null;
  const asking = !pending && state.activeField === def.id;
  const focus = live && (pending !== null || asking);
  const hint = correctionHint(def.id);

  useEffect(() => {
    if (!focus) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [focus]);

  const frame = pending
    ? "border-warn bg-warn-soft ring-2 ring-warn/40"
    : asking && live
      ? "border-brand bg-surface ring-2 ring-brand/30"
      : "border-line bg-surface";

  return (
    <div ref={ref} className={`rounded-xl border shadow-sm transition-colors duration-200 ${frame}`} data-field={def.id}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={hintOpen}
        className="flex w-full cursor-pointer flex-col gap-1 rounded-xl px-3 py-2 text-left hover:bg-brand-soft/40 focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span className="flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-muted">{label.en}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {pending ? (
              <Chip tone="bg-warn text-white" icon="clock" label="Needs confirmation" />
            ) : asking && live ? (
              <Chip tone="bg-brand-soft text-brand-strong" icon="mic" label="Asking now" />
            ) : captured ? (
              <ConfidenceMarker captured={captured} />
            ) : null}
            <Icon name="chevron" className={`size-4 text-muted motion-safe:transition-transform ${hintOpen ? "rotate-180" : ""}`} />
          </span>
        </span>
        {value ? (
          <span className="block w-full break-words text-base font-semibold leading-snug">{value.en}</span>
        ) : (
          <span className="block text-sm text-muted">Awaiting answer</span>
        )}
        {pending ? (
          <span className="block text-sm text-warn">
            Heard “{pending.heard}”. Say yes or no.
          </span>
        ) : null}
      </button>
      <div className="collapse-rows" data-open={hintOpen} inert={!hintOpen}>
        <div>
          <div className="mx-3 mb-2 flex gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-strong">
            <Icon name="mic" className="mt-0.5 size-4 shrink-0" />
            <span>{hint.en}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FieldList({ state, visible, live }: { readonly state: FormState; readonly visible: readonly FieldId[]; readonly live: boolean }) {
  const [hintFor, setHintFor] = useState<FieldId | null>(null);
  const shown = new Set(visible);

  return (
    <div className="flex flex-col gap-4">
      {GROUPS.map((group) => {
        const visibleFields = group.fields.filter((f) => shown.has(f.id));
        const open = visibleFields.length > 0;
        const fields = open ? visibleFields : group.fields;
        return (
          <section key={group.key} aria-label={group.title} className="flex flex-col gap-2">
            <header className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-base font-bold">
                {group.title}
              </h2>
              {group.condition ? (
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${open ? "bg-ok-soft text-ok" : "bg-surface text-muted ring-1 ring-line"}`}>
                  <Icon name="chevron" className={`size-4 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
                  {open ? "Open" : "Closed"}
                </span>
              ) : null}
            </header>
            <div className="collapse-rows" data-open={open} inert={!open}>
              <div>
                <div className="flex flex-col gap-2">
                  {fields.map((def) => (
                    <FieldCard key={def.id} def={def} state={state} live={live} hintOpen={hintFor === def.id} onToggle={() => setHintFor((cur) => (cur === def.id ? null : def.id))} />
                  ))}
                </div>
              </div>
            </div>
            {!open && group.condition ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-2 text-sm text-muted">
                Opens {group.condition.toLowerCase()}.
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
