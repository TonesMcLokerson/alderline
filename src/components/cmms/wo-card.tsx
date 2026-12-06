import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PriorityBadge, TypeBadge, WoBadge } from "@/components/cmms/bits";
import { dueLabel, hoursLabel, money, prettyDate, todayISO } from "@/lib/cmms/format";
import { FAILURE_CODES, type WorkOrder } from "@/lib/cmms/types";
import { useCmms } from "@/lib/cmms/store";

export function WoCard({ wo }: { wo: WorkOrder }) {
  const asset = useCmms((s) => s.assets.find((a) => a.id === wo.assetId));
  const setStatus = useCmms((s) => s.setWoStatus);
  const startComplete = useCmms((s) => s.startComplete);
  const code = FAILURE_CODES.find((f) => f.code === wo.failureCode);
  const today = todayISO();
  const closed = wo.status === "completed" || wo.status === "cancelled";
  const overdue = !closed && wo.dueAt < today;

  return (
    <article className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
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
          <Link to="/assets/$assetId" params={{ assetId: asset.id }} className="font-medium text-fg underline-offset-2 hover:underline">
            {asset.tag} · {asset.name}
          </Link>
        ) : (
          "Unknown asset"
        )}
        <span> · {wo.assignee}</span>
      </p>
      {wo.description ? <p className="mt-2 text-sm">{wo.description}</p> : null}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted">Due</dt>
          <dd className={overdue ? "text-danger" : ""}>
            {prettyDate(wo.dueAt)}
            {wo.status !== "completed" && wo.status !== "cancelled" ? <span className="block text-xs text-muted">{dueLabel(wo.dueAt, today)}</span> : null}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Opened</dt>
          <dd>{prettyDate(wo.openedAt)}</dd>
        </div>
        <div>
          <dt className="text-muted">Downtime</dt>
          <dd className="font-mono tabular-nums">{hoursLabel(wo.downtimeHours)}</dd>
        </div>
        <div>
          <dt className="text-muted">{code ? "Failure" : "Parts"}</dt>
          <dd>{code ? `${code.code} · ${code.label}` : money(wo.partsCost)}</dd>
        </div>
      </dl>
      {wo.notes ? <p className="mt-3 text-sm text-muted">Note: {wo.notes}</p> : null}
      {closed ? null : (
        <div className="mt-3 flex flex-wrap gap-2">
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
