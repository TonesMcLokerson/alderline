import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { MeterTone } from "@/lib/cmms/bands";
import type {
  AssetStatus,
  Criticality,
  Priority,
  Recommendation,
  WoStatus,
  WoType,
} from "@/lib/cmms/types";
import { priorityLabel, statusLabel, typeLabel, woStatusLabel } from "@/lib/cmms/format";
import { cn } from "@/lib/utils";

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-lg border border-border bg-surface shadow-panel", className)}>
      {children}
    </section>
  );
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
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
          {kicker}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-[1.75rem]">{title}</h1>
        {lede ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{lede}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

const toneBar = {
  neutral: "bg-border",
  danger: "bg-danger",
  warn: "bg-warn",
  good: "bg-good",
  info: "bg-primary",
} as const;

export function Stat({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: keyof typeof toneBar;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
      <div className={cn("h-1", toneBar[tone])} />
      <div className="px-4 py-3">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</p>
        <p className="mt-1.5 font-mono text-3xl font-medium tracking-tight tabular-nums">{value}</p>
        {detail ? <p className="mt-1 text-sm text-muted">{detail}</p> : null}
      </div>
    </div>
  );
}

const meterFill = {
  primary: "bg-primary",
  good: "bg-good",
  warn: "bg-warn",
  danger: "bg-danger",
} satisfies Record<MeterTone, string>;

export function Meter({
  value,
  label,
  tone = "primary",
}: {
  value: number;
  label: string;
  tone?: MeterTone;
}) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-mono tabular-nums">{Math.round(value)}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-surface-2"
        role="meter"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.max(100, Math.round(value))}
        aria-label={label}
      >
        <div
          className={cn("h-full rounded-full", meterFill[tone])}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function MiniMeter({ value, tone = "primary" }: { value: number; tone?: MeterTone }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <span
          className={cn("block h-full rounded-full", meterFill[tone])}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="font-mono text-sm tabular-nums">{Math.round(value)}%</span>
    </span>
  );
}

export function ClassMark({ value }: { value: Criticality }) {
  return (
    <span
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-md border font-mono text-xs font-medium",
        value === "A" && "border-primary/30 bg-info-bg text-primary",
        value === "B" && "border-warn/30 bg-warn-bg text-warn",
        value === "C" && "border-border bg-surface-2 text-fg",
      )}
    >
      {value}
    </span>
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

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-border bg-surface-2/70 px-3 py-6 text-center text-sm text-muted">
      {children}
    </p>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full flex-wrap gap-px overflow-hidden rounded-md border border-border bg-border"
    >
      {options.map((opt) => {
        const on = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(opt.id)}
            className={cn(
              "min-h-11 px-3 text-sm font-medium",
              on ? "bg-primary text-primary-fg" : "bg-surface text-fg hover:bg-surface-2",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      <input
        className={cn(controlClass, "pl-9")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
    </div>
  );
}

export const controlClass =
  "h-11 w-full rounded-md border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";

export const thClass =
  "sticky top-0 z-10 bg-surface-2 px-3 py-2.5 text-left text-[11px] font-semibold tracking-wide text-muted uppercase";

export const tdClass = "border-t border-border px-3 py-3 align-middle";
