import type { SyncStatus } from "@apniboli/core";
import { Icon, type IconName } from "./icons";

interface PillLook {
  readonly icon: IconName;
  readonly tone: string;
  readonly label: string;
  readonly detail?: string | undefined;
}

function look(status: SyncStatus, online: boolean): PillLook {
  const queued = status.pending > 0 ? `${status.pending} waiting to upload` : undefined;

  if (!online || status.kind === "offline") {
    return { icon: "cloudOff", tone: "bg-surface text-muted ring-line", label: "Offline", detail: queued };
  }

  switch (status.kind) {
    case "syncing":
      return { icon: "spinner", tone: "bg-brand-soft text-brand-strong ring-brand/20", label: "Uploading…", detail: queued };
    case "saved":
      return { icon: "cloudCheck", tone: "bg-ok-soft text-ok ring-ok/20", label: "Uploaded", detail: queued ?? status.portalRef };
    case "error":
      return { icon: "alert", tone: "bg-bad-soft text-bad ring-bad/20", label: "Upload paused", detail: queued };
    case "idle":
      return queued
        ? { icon: "cloudUp", tone: "bg-warn-soft text-warn ring-warn/20", label: "Upload pending", detail: queued }
        : { icon: "cloudCheck", tone: "bg-surface text-muted ring-line", label: "Online" };
  }
}

export function SyncPill({ status, online }: { readonly status: SyncStatus | null; readonly online: boolean }) {
  const pill = look(status ?? { kind: "idle", pending: 0 }, online);

  return (
    <div role="status" aria-atomic="true" className={`inline-flex max-w-[13rem] items-center gap-2 rounded-xl px-2.5 py-1.5 ring-1 ring-inset ${pill.tone}`}>
      <Icon name={pill.icon} className={`size-4 shrink-0 ${pill.icon === "spinner" ? "motion-safe:animate-spin" : ""}`} />
      <span className="min-w-0 break-words leading-tight">
        <span className="block text-xs font-semibold">{pill.label}</span>
        {pill.detail ? <span className="block text-[11px]">{pill.detail}</span> : null}
      </span>
    </div>
  );
}
