import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { AssetStatus, Priority, Recommendation, WoStatus, WoType } from "@/lib/cmms/types";
import { priorityLabel, statusLabel, typeLabel, woStatusLabel } from "@/lib/cmms/format";
import { cn } from "@/lib/utils";

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-xl border border-border bg-surface p-4 shadow-panel", className)}>{children}</section>;
}

export function PageIntro({
  kicker,
  title,
  lede,
  action,
}: {
  kicker: string;
  title: string;
  lede?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="font-mono text-xs tracking-widest text-muted uppercase">{kicker}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        {lede ? <p className="mt-1 max-w-2xl text-sm text-muted">{lede}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-mono text-2xl font-medium tracking-tight tabular-nums md:text-3xl">{value}</p>
      <p className="mt-1 text-sm text-muted">{detail}</p>
    </div>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums">{Math.round(width)}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuenow={Math.round(width)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

const assetTone: Record<AssetStatus, "good" | "warn" | "danger" | "neutral"> = {
  running: "good",
  degraded: "warn",
  down: "danger",
  standby: "neutral",
};

const woTone: Record<WoStatus, "good" | "warn" | "danger" | "neutral" | "info"> = {
  open: "info",
  in_progress: "warn",
  waiting_parts: "warn",
  completed: "good",
  cancelled: "neutral",
};

const priorityTone: Record<Priority, "good" | "warn" | "danger" | "neutral" | "info"> = {
  emergency: "danger",
  high: "warn",
  medium: "info",
  low: "neutral",
};

const recTone: Record<Recommendation, "good" | "warn" | "danger" | "neutral" | "info"> = {
  Replace: "danger",
  "Plan replace": "warn",
  Watch: "info",
  Run: "good",
};

export function AssetBadge({ status }: { status: AssetStatus }) {
  return <Badge tone={assetTone[status]}>{statusLabel(status)}</Badge>;
}

export function WoBadge({ status }: { status: WoStatus }) {
  return <Badge tone={woTone[status]}>{woStatusLabel(status)}</Badge>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={priorityTone[priority]}>{priorityLabel(priority)}</Badge>;
}

export function TypeBadge({ type }: { type: WoType }) {
  return <Badge tone="neutral">{typeLabel(type)}</Badge>;
}

export function RecBadge({ value }: { value: Recommendation }) {
  return <Badge tone={recTone[value]}>{value}</Badge>;
}

export const controlClass =
  "h-11 w-full rounded-sm border border-border bg-surface px-3 text-sm text-fg outline-none focus-visible:ring-2 focus-visible:ring-primary/40";
