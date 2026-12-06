import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PriorityBadge, TypeBadge, WoBadge } from "@/components/cmms/bits";
import { dueLabel, hoursLabel, money, prettyDate, todayISO } from "@/lib/cmms/format";
import { FAILURE_CODES, type Priority, type WorkOrder } from "@/lib/cmms/types";
import { useCmms } from "@/lib/cmms/store";
import { cn } from "@/lib/utils";

const stripe: Record<Priority, string> = {
  emergency: "border-l-danger",
  high: "border-l-warn",
  medium: "border-l-primary",
  low: "border-l-border",
};

export function WoCard({ wo }: { wo: WorkOrder }) {
  const asset = useCmms((s) => s.assets.find((a) => a.id === wo.assetId));
  const setStatus = useCmms((s) => s.setWoStatus);
  const startComplete = useCmms((s) => s.startComplete);
  const code = FAILURE_CODES.find((f) => f.code === wo.failureCode);
  const today = todayISO();
  const closed = wo.status === "completed" || wo.status === "cancelled";
  const overdue = !closed && wo.dueAt < today;

  return (
    <article
      className={cn(
        "overflow-hidden rounded-lg border border-border border-l-4 bg-surface shadow-panel",
        stripe[wo.priority],
      )}
    >
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted tabular-nums">{wo.number}</p>
            <h3 className="mt-1 text-base font-semibold tracking-tight">{wo.title}</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <PriorityBadge priority={wo.priority} />
            <TypeBadge type={wo.type} />
            <WoBadge status={wo.status} />
          </div>
        </div>
        <p className="mt-2 text-sm text-muted">
          {asset ? (
            <Link
              to="/assets/$assetId"
              params={{ assetId: asset.id }}
              className="font-medium text-fg underline-offset-2 hover:text-primary hover:underline"
            >
              <span className="font-mono">{asset.tag}</span> · {asset.name}
            </Link>
          ) : (
            "Unknown asset"
          )}
          <span> · {wo.assignee}</span>
        </p>
        {wo.description ? <p className="mt-2 text-sm leading-relaxed">{wo.description}</p> : null}
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border text-sm sm:grid-cols-4">
          <div className="bg-surface px-3 py-2">
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Due</dt>
            <dd className={cn("mt-0.5 font-medium", overdue && "text-danger")}>
              {prettyDate(wo.dueAt)}
            </dd>
            {wo.status !== "completed" && wo.status !== "cancelled" ? (
              <p className={cn("text-xs", overdue ? "text-danger" : "text-muted")}>
                {dueLabel(wo.dueAt, today)}
              </p>
            ) : null}
          </div>
          <div className="bg-surface px-3 py-2">
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Opened</dt>
            <dd className="mt-0.5">{prettyDate(wo.openedAt)}</dd>
          </div>
          <div className="bg-surface px-3 py-2">
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
              Downtime
            </dt>
            <dd className="mt-0.5 font-mono tabular-nums">{hoursLabel(wo.downtimeHours)}</dd>
          </div>
          <div className="bg-surface px-3 py-2">
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
              {code ? "Failure" : "Parts"}
            </dt>
            <dd className="mt-0.5">
              {code ? `${code.code} · ${code.label}` : money(wo.partsCost)}
            </dd>
          </div>
        </dl>
        {wo.notes ? <p className="mt-3 text-sm text-muted">Note: {wo.notes}</p> : null}
      </div>
      {closed ? null : (
        <div className="flex flex-wrap gap-2 border-t border-border bg-surface-2/80 px-4 py-3">
          {wo.status === "open" ? (
            <Button variant="secondary" onClick={() => setStatus(wo.id, "in_progress")}>
              Start
            </Button>
          ) : null}
          {wo.status === "in_progress" ? (
            <Button variant="secondary" onClick={() => setStatus(wo.id, "waiting_parts")}>
              Waiting on parts
            </Button>
          ) : null}
          {wo.status === "waiting_parts" ? (
            <Button variant="secondary" onClick={() => setStatus(wo.id, "in_progress")}>
              Resume
            </Button>
          ) : null}
          <Button onClick={() => startComplete(wo.id)}>Complete</Button>
          <Button variant="ghost" onClick={() => setStatus(wo.id, "cancelled")}>
            Cancel
          </Button>
        </div>
      )}
    </article>
  );
}
