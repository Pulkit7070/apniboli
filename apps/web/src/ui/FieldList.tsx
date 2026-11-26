import { useEffect, useRef, useState } from "react";
import { FIELDS, type CapturedField, type FieldDef, type FieldId, type FormState } from "@apniboli/core";
import { CONFIDENCE_LABELS, FIELD_LABELS, confidenceLevel, correctionHint, formatValue, type Bilingual, type ConfidenceLevel } from "./format";
import { Icon } from "./icons";

interface Group {
  readonly key: string;
  readonly title: Bilingual;
  readonly condition: Bilingual | null;
  readonly fields: readonly FieldDef[];
}

const GROUPS: readonly Group[] = [
  { key: "basic", title: { hi: "बुनियादी जानकारी", en: "Basic details" }, condition: null, fields: FIELDS.filter((f) => !f.showIf) },
  {
    key: "pregnant",
    title: { hi: "गर्भावस्था", en: "Pregnancy" },
    condition: { hi: "गर्भवती होने पर", en: "If currently pregnant" },
    fields: FIELDS.filter((f) => f.showIf?.field === "is_pregnant" && f.showIf.equals === true),
  },
  {
    key: "planning",
    title: { hi: "परिवार नियोजन", en: "Family planning" },
    condition: { hi: "गर्भवती न होने पर", en: "If not pregnant" },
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
      <span>{label.hi}</span>
      <span className="sr-only">{label.en}</span>
    </span>
  );
}

function Chip({ tone, icon, label }: { readonly tone: string; readonly icon: "clock" | "mic"; readonly label: Bilingual }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      <Icon name={icon} className="size-3.5" />
      {label.hi}
      <span className="sr-only">{label.en}</span>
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
      ? "border-brand bg-white ring-2 ring-brand/30"
      : "border-line bg-white";

  return (
    <div ref={ref} className={`rounded-2xl border transition-colors duration-200 ${frame}`} data-field={def.id}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={hintOpen}
        className="flex w-full cursor-pointer flex-col gap-1 rounded-2xl px-4 py-3 text-left"
      >
        <span className="flex w-full items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-muted">{label.hi}</span>
            <span className="block text-xs text-muted/90">{label.en}</span>
          </span>
          {pending ? (
            <Chip tone="bg-warn text-white" icon="clock" label={{ hi: "पुष्टि बाकी", en: "Needs confirmation" }} />
          ) : asking && live ? (
            <Chip tone="bg-brand text-white" icon="mic" label={{ hi: "अभी पूछ रहे हैं", en: "Asking now" }} />
          ) : captured ? (
            <ConfidenceMarker captured={captured} />
          ) : null}
        </span>
        {value ? (
          <span className="block">
            <span className="block text-xl font-semibold leading-snug break-words">{value.hi}</span>
            {value.en !== value.hi ? <span className="block text-sm text-muted">{value.en}</span> : null}
          </span>
        ) : (
          <span className="block text-base text-muted">अभी बाकी · Not yet</span>
        )}
        {pending ? (
          <span className="block text-sm text-warn">
            सुना: “{pending.heard}” · हाँ या नहीं बोलिए
          </span>
        ) : null}
      </button>
      <div className="collapse-rows" data-open={hintOpen} inert={!hintOpen}>
        <div>
          <div className="mx-4 mb-3 flex gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-strong">
            <Icon name="mic" className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="block font-medium">{hint.hi}</span>
              <span className="block text-xs">{hint.en}</span>
            </span>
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
    <div className="flex flex-col gap-5">
      {GROUPS.map((group) => {
        const visibleFields = group.fields.filter((f) => shown.has(f.id));
        const open = visibleFields.length > 0;
        const fields = open ? visibleFields : group.fields;
        return (
          <section key={group.key} aria-label={group.title.en} className="flex flex-col gap-2">
            <header className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-base font-bold">
                {group.title.hi} <span className="text-sm font-medium text-muted">· {group.title.en}</span>
              </h2>
              {group.condition ? (
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${open ? "text-ok" : "text-muted"}`}>
                  <Icon name="chevron" className={`size-4 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
                  {open ? "खुला" : "बंद"} · {group.condition.hi}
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
                {group.condition.hi} ये सवाल खुलेंगे · {group.condition.en}
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
