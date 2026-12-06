import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyNote, PageIntro } from "@/components/cmms/bits";
import { NodeFilter } from "@/components/cmms/node-filter";
import { dueLabel, hoursLabel, prettyDate, todayISO, addDaysISO } from "@/lib/cmms/format";
import { subtreeIds } from "@/lib/cmms/hierarchy";
import { forecastMeter, planDueDate } from "@/lib/cmms/meters";
import { can } from "@/lib/cmms/permissions";
import { openPlanWork, useCmms } from "@/lib/cmms/store";
import type { PmPlan } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

export function ScheduleView() {
  const plans = useCmms((s) => s.plans);
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const readings = useCmms((s) => s.meterReadings);
  const release = useCmms((s) => s.releasePlan);
  const today = todayISO();
  const [nodeId, setNodeId] = useState("");
  const scope = nodeId ? new Set(subtreeIds(assets, nodeId, true)) : null;
  const visible = scope ? plans.filter((plan) => scope.has(plan.assetId)) : plans;

  useEffect(() => {
    document.title = "Schedule · Alderline";
  }, []);

  const dueOf = (plan: PmPlan) => {
    const history = readings.filter((reading) => reading.meterId === plan.meterId);
    const forecast =
      plan.meterId && plan.meterInterval
        ? forecastMeter(history, plan.meterInterval, plan.lastMeter, today)
        : null;
    return planDueDate(plan, forecast?.date ?? null);
  };
  const sorted = [...visible].sort((a, b) => dueOf(a).localeCompare(dueOf(b)));
  const weekEnd = addDaysISO(today, 7);
  const groups = [
    { id: "overdue", title: "Overdue", items: sorted.filter((p) => dueOf(p) < today) },
    {
      id: "week",
      title: "Next 7 days",
      items: sorted.filter((p) => dueOf(p) >= today && dueOf(p) <= weekEnd),
    },
    { id: "later", title: "Later", items: sorted.filter((p) => dueOf(p) > weekEnd) },
  ];

  return (
    <div>
      <PageIntro
        kicker="Preventive schedule"
        title="What the plan says is due"
        lede="Release a plan into a work order when the crew can take it. The next date moves when that order is closed."
      />
      <div className="mb-4">
        <NodeFilter id="plan-location" value={nodeId} onChange={setNodeId} />
      </div>
      <div className="grid gap-6">
        {groups.map((group) => (
          <section key={group.id}>
            <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
              <span className={group.id === "overdue" ? "text-danger" : "text-fg"}>
                {group.title}
              </span>
              <span className="font-mono text-xs font-normal text-muted tabular-nums">
                {group.items.length}
              </span>
            </h2>
            {group.items.length === 0 ? (
              <div className="mt-3">
                <EmptyNote>Nothing in this window.</EmptyNote>
              </div>
            ) : (
              <div className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
                {group.items.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    due={dueOf(plan)}
                    today={today}
                    assetTag={assets.find((a) => a.id === plan.assetId)?.tag ?? plan.assetId}
                    assetName={assets.find((a) => a.id === plan.assetId)?.name ?? ""}
                    openId={openPlanWork(plan.id, workOrders)?.id}
                    openNumber={openPlanWork(plan.id, workOrders)?.number}
                    onRelease={() => {
                      void (async () => {
                        const id = await release(plan.id);
                        const number = useCmms
                          .getState()
                          .workOrders.find((wo) => wo.id === id)?.number;
                        toast(number ? `Released ${number}` : "Already on the board");
                      })();
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function PlanRow({
  plan,
  due,
  today,
  assetTag,
  assetName,
  openId,
  openNumber,
  onRelease,
}: {
  plan: PmPlan;
  due: string;
  today: string;
  assetTag: string;
  assetName: string;
  openId?: string;
  openNumber?: string;
  onRelease: () => void;
}) {
  const overdue = due < today;
  const role = useCmms((s) => s.user?.role);
  const mayRelease = role ? can(role, "plan.release") : false;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <p className="font-medium">{plan.title}</p>
          <p className={cn("text-sm", overdue ? "font-medium text-danger" : "text-muted")}>
            {dueLabel(due, today)}
            {plan.trigger && plan.trigger !== "calendar" ? ` · ${plan.trigger}` : ""}
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">
          <Link
            to="/assets/$assetId"
            params={{ assetId: plan.assetId }}
            className="text-fg hover:text-primary hover:underline"
          >
            <span className="font-mono">{assetTag}</span>
            {assetName ? ` · ${assetName}` : ""}
          </Link>
          <span>
            {" "}
            · {plan.trade} · {hoursLabel(plan.estimatedHours)} · {prettyDate(plan.nextDue)}
          </span>
        </p>
      </div>
      {openId ? (
        <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-muted">
          {openNumber} is already open
        </p>
      ) : mayRelease ? (
        <Button variant={overdue ? "primary" : "secondary"} onClick={onRelease}>
          Release order
        </Button>
      ) : null}
    </div>
  );
}
