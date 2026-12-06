import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  AssetBadge,
  EmptyNote,
  PageIntro,
  Panel,
  PriorityBadge,
  Stat,
} from "@/components/cmms/bits";
import { DowntimeChart } from "@/components/cmms/downtime-chart";
import { PoBadge, StockFlag } from "@/components/cmms/stock-bits";
import { dueLabel, hoursLabel, num, todayISO, addDaysISO, isOpenStatus } from "@/lib/cmms/format";
import { isLowStock } from "@/lib/cmms/inventory";
import { downtimeByArea, downtimeSince, meanResponseDays } from "@/lib/cmms/metrics";
import { useCmms } from "@/lib/cmms/store";

export function Board() {
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const plans = useCmms((s) => s.plans);
  const technicians = useCmms((s) => s.technicians);
  const parts = useCmms((s) => s.parts);
  const purchaseOrders = useCmms((s) => s.purchaseOrders);
  const today = todayISO();

  useEffect(() => {
    document.title = "Shift board · Alderline";
  }, []);

  const down = assets.filter((a) => a.status === "down");
  const degraded = assets.filter((a) => a.status === "degraded");
  const unhealthy = down.length + degraded.length;
  const breakFix = workOrders.filter((wo) => wo.type === "corrective" && isOpenStatus(wo.status));
  const overduePlans = plans.filter((p) => p.nextDue < today);
  const dueWeek = plans
    .filter((p) => p.nextDue >= today && p.nextDue <= addDaysISO(today, 7))
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const downtime = downtimeSince(workOrders, today, 30);
  const response = meanResponseDays(workOrders, today);
  const chart = downtimeByArea(workOrders, assets, today, 90);
  const attentionAssets = [...down, ...degraded];
  const hotWork = workOrders
    .filter(
      (wo) => isOpenStatus(wo.status) && (wo.priority === "emergency" || wo.priority === "high"),
    )
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const crew = technicians.map((tech) => ({
    tech,
    count: workOrders.filter((wo) => wo.assignee === tech.name && isOpenStatus(wo.status)).length,
  }));
  const peak = Math.max(1, ...crew.map((row) => row.count));
  const lowParts = parts
    .filter(isLowStock)
    .sort((a, b) => a.onHand - b.onHand || a.number.localeCompare(b.number));
  const openPos = purchaseOrders.filter(
    (po) => po.status === "draft" || po.status === "issued" || po.status === "partial",
  );

  return (
    <div>
      <PageIntro
        kicker="Shift board"
        title="What cannot wait"
        lede="Down assets, open break-fixes, and maintenance that has already slipped past its date."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat
          label="Not healthy"
          value={String(unhealthy)}
          detail={`${down.length} down · ${degraded.length} degraded`}
          tone={unhealthy > 0 ? "danger" : "good"}
        />
        <Stat
          label="Open break-fix"
          value={String(breakFix.length)}
          detail={`${hotWork.filter((w) => w.type === "corrective").length} high or emergency`}
          tone={breakFix.length > 0 ? "warn" : "good"}
        />
        <Stat
          label="Overdue plans"
          value={String(overduePlans.length)}
          detail="Preventive work past its date"
          tone={overduePlans.length > 0 ? "danger" : "good"}
        />
        <Stat
          label="Below reorder"
          value={String(lowParts.length)}
          detail={lowParts.length > 0 ? "Parts at or under the min" : "Crib is above the mins"}
          tone={lowParts.length > 0 ? "danger" : "good"}
        />
        <Stat
          label="Open purchase orders"
          value={String(openPos.length)}
          detail="Draft, issued, or partial"
          tone={openPos.length > 0 ? "info" : "neutral"}
        />
        <Stat
          label="Downtime, 30 days"
          value={hoursLabel(Math.round(downtime * 10) / 10)}
          detail={
            response == null
              ? "No closed break-fix in 90 days"
              : `Mean close ${num(response, 1)} days`
          }
          tone="info"
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <Panel className="p-4 lg:col-span-3">
          <h2 className="text-base font-semibold">Needs a decision</h2>
          {attentionAssets.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>Every asset is running or on standby.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2">
              {attentionAssets.map((asset) => (
                <li
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
                >
                  <div className="min-w-0">
                    <Link
                      to="/assets/$assetId"
                      params={{ assetId: asset.id }}
                      className="font-mono text-sm font-medium tracking-tight hover:text-primary"
                    >
                      {asset.tag}
                    </Link>
                    <p className="text-sm text-muted">
                      {asset.name} · {asset.area} · criticality {asset.criticality}
                    </p>
                  </div>
                  <AssetBadge status={asset.status} />
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 text-sm font-semibold">Priority work still open</h3>
          {hotWork.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>No high or emergency orders open.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-1">
              {hotWork.map((wo) => {
                const asset = assets.find((a) => a.id === wo.assetId);
                const due = dueLabel(wo.dueAt, today);
                return (
                  <li
                    key={wo.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{wo.title}</p>
                      <p className="text-sm text-muted">
                        <span className="font-mono">{wo.number}</span>
                        {" · "}
                        {asset?.tag} · {wo.assignee} ·{" "}
                        <span
                          className={
                            due.includes("overdue") ? "font-medium text-danger" : undefined
                          }
                        >
                          {due}
                        </span>
                      </p>
                    </div>
                    <PriorityBadge priority={wo.priority} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel className="p-4 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Due this week</h2>
            <Link
              to="/schedule"
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Schedule
            </Link>
          </div>
          {dueWeek.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>Nothing due in the next seven days.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2">
              {dueWeek.map((plan) => {
                const asset = assets.find((a) => a.id === plan.assetId);
                const due = dueLabel(plan.nextDue, today);
                return (
                  <li key={plan.id} className="border-t border-border py-3 first:border-t-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium">{plan.title}</p>
                      <p className={cnDue(due)}>{due}</p>
                    </div>
                    <p className="mt-0.5 text-sm text-muted">
                      <span className="font-mono">{asset?.tag}</span> · {plan.trade}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Panel className="p-4 lg:col-span-3">
          <h2 className="text-base font-semibold">Downtime by area, 90 days</h2>
          <p className="mt-1 text-sm text-muted">
            Hours logged on work orders, including jobs still open.
          </p>
          <div className="mt-3">
            <DowntimeChart data={chart} />
          </div>
        </Panel>
        <Panel className="p-4 lg:col-span-2">
          <h2 className="text-base font-semibold">Crew load</h2>
          <p className="mt-1 text-sm text-muted">Open orders on each person.</p>
          <ul className="mt-2">
            {crew.map(({ tech, count }) => (
              <li
                key={tech.id}
                className="flex items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
              >
                <div className="min-w-0">
                  <p className="font-medium">{tech.name}</p>
                  <p className="text-sm text-muted">
                    {tech.trade} · {tech.shift}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(count / peak) * 100}%` }}
                    />
                  </div>
                  <p className="w-6 text-right font-mono text-sm tabular-nums">{count}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Panel className="p-4 lg:col-span-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Below reorder</h2>
            <Link
              to="/parts"
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Parts
            </Link>
          </div>
          {lowParts.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>Every bin is above its reorder point.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2">
              {lowParts.map((part) => (
                <li
                  key={part.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
                >
                  <div className="min-w-0">
                    <Link
                      to="/parts/$partId"
                      params={{ partId: part.id }}
                      className="font-mono text-sm font-medium tracking-tight hover:text-primary"
                    >
                      {part.number}
                    </Link>
                    <p className="text-sm text-muted">
                      {part.description} · {part.bin} · {part.onHand} on hand, min {part.minQty}
                    </p>
                  </div>
                  <StockFlag part={part} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className="p-4 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Purchase orders</h2>
            <Link
              to="/purchasing"
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Purchasing
            </Link>
          </div>
          {openPos.length === 0 ? (
            <div className="mt-3">
              <EmptyNote>No draft or open order with a vendor.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2">
              {openPos.map((po) => (
                <li
                  key={po.id}
                  className="flex items-center justify-between gap-3 border-t border-border py-3 first:border-t-0"
                >
                  <div className="min-w-0">
                    <Link
                      to="/purchasing/$poId"
                      params={{ poId: po.id }}
                      className="font-mono text-sm font-medium hover:text-primary"
                    >
                      {po.number}
                    </Link>
                    <p className="text-sm text-muted">{po.vendor}</p>
                  </div>
                  <PoBadge status={po.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function cnDue(due: string) {
  if (due.includes("overdue")) return "shrink-0 text-sm font-medium text-danger";
  if (due === "Due today") return "shrink-0 text-sm font-medium text-warn";
  return "shrink-0 text-sm text-muted";
}
