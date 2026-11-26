import type { SyncStatus } from "@apniboli/core";
import { Icon, type IconName } from "./icons";

interface PillLook {
  readonly icon: IconName;
  readonly tone: string;
  readonly hi: string;
  readonly en: string;
  readonly spin?: boolean;
}

function look(status: SyncStatus, online: boolean): PillLook {
  const queued = status.pending > 0 ? ` · ${status.pending} कतार में` : "";
  const queuedEn = status.pending > 0 ? `, ${status.pending} queued` : "";
  if (status.kind === "offline" || !online) return { icon: "cloudOff", tone: "bg-slate-200 text-slate-800", hi: `ऑफ़लाइन${queued}`, en: `Offline${queuedEn}` };
  switch (status.kind) {
    case "syncing":
      return { icon: "spinner", tone: "bg-brand-soft text-brand-strong", hi: "भेज रहे हैं", en: `Syncing ${status.pending}`, spin: true };
    case "saved":
      return { icon: "cloudCheck", tone: "bg-ok-soft text-ok", hi: `सेव और अपलोड · ${status.portalRef}`, en: `Saved and uploaded${queuedEn}` };
    case "error":
      return { icon: "alert", tone: "bg-bad-soft text-bad", hi: `भेजना रुका${queued}`, en: `Sync paused: ${status.message}` };
    case "idle":
      return status.pending > 0
        ? { icon: "cloudUp", tone: "bg-warn-soft text-warn", hi: `${status.pending} कतार में`, en: `${status.pending} queued` }
        : { icon: "cloudCheck", tone: "bg-white text-muted border border-line", hi: "ऑनलाइन", en: "Online, nothing pending" };
  }
}

export function SyncPill({ status, online }: { readonly status: SyncStatus | null; readonly online: boolean }) {
  const pill = look(status ?? { kind: "idle", pending: 0 }, online);
  return (
    <div role="status" aria-live="polite" className={`flex max-w-[13rem] items-center gap-1.5 rounded-full px-3 py-1 ${pill.tone}`}>
      <Icon name={pill.icon} className={`size-4 shrink-0 ${pill.spin ? "animate-spin" : ""}`} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-xs font-semibold">{pill.hi}</span>
        <span className="block truncate text-[11px] opacity-80">{pill.en}</span>
      </span>
    </div>
  );
}
