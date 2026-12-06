import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { controlClass, PriorityBadge, TypeBadge, WoBadge } from "@/components/cmms/bits";
import { ChecklistOnWo } from "@/components/cmms/checklist-on-wo";
import { dueLabel, hoursLabel, isOpenStatus, money, prettyDate, todayISO } from "@/lib/cmms/format";
import { can, canTouchAssignee } from "@/lib/cmms/permissions";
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
  const parts = useCmms((s) => s.parts);
  const role = useCmms((s) => s.user?.role);
  const actorName = useCmms((s) => s.user?.name ?? "");
  const issuePart = useCmms((s) => s.issuePart);
  const returnPart = useCmms((s) => s.returnPart);
  const [issuing, setIssuing] = useState(false);
  const [partId, setPartId] = useState("");
  const [qty, setQty] = useState("1");
  const [issueError, setIssueError] = useState("");
  const code = FAILURE_CODES.find((f) => f.code === wo.failureCode);
  const today = todayISO();
  const closed = wo.status === "completed" || wo.status === "cancelled";
  const mayUpdate =
    !!role && can(role, "work.update") && canTouchAssignee(role, wo.assignee, actorName);
  const mayIssue =
    !!role && can(role, "parts.issue") && (role !== "technician" || wo.assignee === actorName);
  const overdue = !closed && wo.dueAt < today;
  const used = wo.partsUsed ?? [];
  const usedTotal = used.reduce((sum, line) => sum + line.qty * line.unitCost, 0);
  const fitting = parts.filter((part) => part.assetIds.includes(wo.assetId));
  const others = parts.filter((part) => !part.assetIds.includes(wo.assetId));
  const selected = partId || fitting[0]?.id || parts[0]?.id || "";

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
        {used.length > 0 ? (
          <div className="mt-3">
            <h4 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
              Parts used
              <span className="ml-2 font-mono font-medium tracking-normal text-fg normal-case">
                {money(usedTotal)}
              </span>
            </h4>
            <ul className="mt-1">
              {used.map((line) => {
                const part = parts.find((item) => item.id === line.partId);
                return (
                  <li
                    key={line.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm"
                  >
                    <span>
                      <Link
                        to="/parts/$partId"
                        params={{ partId: line.partId }}
                        className="font-mono hover:text-primary"
                      >
                        {part?.number ?? line.partId}
                      </Link>
                      <span className="text-muted">
                        {" "}
                        · {line.qty} × {money(line.unitCost)}
                      </span>
                    </span>
                    {mayIssue && isOpenStatus(wo.status) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          void (async () => {
                            const message = await returnPart(wo.id, line.id, line.qty);
                            if (message) setIssueError(message);
                          })();
                        }}
                      >
                        Return
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {issuing && mayIssue && isOpenStatus(wo.status) ? (
          <form
            className="mt-3 grid gap-2 sm:grid-cols-[1fr_6rem_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                const message = await issuePart(wo.id, selected, Number(qty));
                if (message) {
                  setIssueError(message);
                  return;
                }
                setIssueError("");
                setIssuing(false);
                setQty("1");
              })();
            }}
          >
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Part</span>
              <select
                className={controlClass}
                value={selected}
                onChange={(e) => setPartId(e.target.value)}
              >
                {fitting.length > 0 ? (
                  <optgroup label="Fits this asset">
                    {fitting.map((part) => (
                      <option key={part.id} value={part.id}>
                        {part.number} · {part.onHand} on hand
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {others.length > 0 ? (
                  <optgroup label="Other parts">
                    {others.map((part) => (
                      <option key={part.id} value={part.id}>
                        {part.number} · {part.onHand} on hand
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Qty</span>
              <input
                className={controlClass}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            <div className="flex items-end gap-2">
              <Button type="submit">Issue</Button>
              <Button variant="ghost" onClick={() => setIssuing(false)}>
                Close
              </Button>
            </div>
          </form>
        ) : null}
        {issueError ? (
          <p className="mt-2 text-sm text-danger" role="alert">
            {issueError}
          </p>
        ) : null}
        <ChecklistOnWo wo={wo} />
        {wo.notes ? <p className="mt-3 text-sm text-muted">Note: {wo.notes}</p> : null}
      </div>
      {closed || (!mayUpdate && !mayIssue) ? null : (
        <div className="flex flex-wrap gap-2 border-t border-border bg-surface-2/80 px-4 py-3">
          {mayUpdate && wo.status === "open" ? (
            <Button
              variant="secondary"
              onClick={() => {
                void setStatus(wo.id, "in_progress");
              }}
            >
              Start
            </Button>
          ) : null}
          {mayUpdate && wo.status === "in_progress" ? (
            <Button
              variant="secondary"
              onClick={() => {
                void setStatus(wo.id, "waiting_parts");
              }}
            >
              Waiting on parts
            </Button>
          ) : null}
          {mayUpdate && wo.status === "waiting_parts" ? (
            <Button
              variant="secondary"
              onClick={() => {
                void setStatus(wo.id, "in_progress");
              }}
            >
              Resume
            </Button>
          ) : null}
          {mayIssue && isOpenStatus(wo.status) ? (
            <Button variant="secondary" onClick={() => setIssuing((open) => !open)}>
              Issue part
            </Button>
          ) : null}
          {mayUpdate ? <Button onClick={() => startComplete(wo.id)}>Complete</Button> : null}
          {mayUpdate ? (
            <Button
              variant="ghost"
              onClick={() => {
                void setStatus(wo.id, "cancelled");
              }}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      )}
    </article>
  );
}
