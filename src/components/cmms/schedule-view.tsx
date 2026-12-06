import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageIntro, Panel } from "@/components/cmms/bits";
import { dueLabel, hoursLabel, prettyDate, todayISO, addDaysISO } from "@/lib/cmms/format";
import { openPlanWork, useCmms } from "@/lib/cmms/store";
import type { PmPlan } from "@/lib/cmms/types";

export function ScheduleView() {
  const plans = useCmms((s) => s.plans);
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const release = useCmms((s) => s.releasePlan);
  const today = todayISO();

  useEffect(() => {
    document.title = "Schedule · Alderline";
  }, []);

  const sorted = [...plans].sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const weekEnd = addDaysISO(today, 7);
  const groups = [
    { id: "overdue", title: "Overdue", items: sorted.filter((p) => p.nextDue < today) },
    { id: "week", title: "Next 7 days", items: sorted.filter((p) => p.nextDue >= today && p.nextDue <= weekEnd) },
    { id: "later", title: "Later", items: sorted.filter((p) => p.nextDue > weekEnd) },
  ];

  return (
    <div>
      <PageIntro
        kicker="Preventive schedule"
        title="What the plan says is due"
        lede="Release a plan into a work order when the crew can take it. The next date moves when that order is closed."
      />
      <div className="grid gap-4">
        {groups.map((group) => (
          <section key={group.id}>
            <h2 className="text-base font-semibold">
              {group.title}
              <span className="ml-2 font-mono text-sm font-normal text-muted tabular-nums">{group.items.length}</span>
            </h2>
            <div className="mt-3 grid gap-3">
              {group.items.map((plan) => (
                <PlanRow
                  key={plan.id}
                  plan={plan}
                  today={today}
                  assetTag={assets.find((a) => a.id === plan.assetId)?.tag ?? plan.assetId}
                  assetName={assets.find((a) => a.id === plan.assetId)?.name ?? ""}
                  openId={openPlanWork(plan.id, workOrders)?.id}
                  openNumber={openPlanWork(plan.id, workOrders)?.number}
                  onRelease={() => {
                    const id = release(plan.id);
                    const number = useCmms.getState().workOrders.find((wo) => wo.id === id)?.number;
                    toast(number ? `Released ${number}` : "Already on the board");
                  }}
                />
              ))}
              {group.items.length === 0 ? <p className="text-sm text-muted">Nothing in this window.</p> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function PlanRow({
  plan,
  today,
  assetTag,
  assetName,
  openId,
  openNumber,
  onRelease,
}: {
  plan: PmPlan;
  today: string;
  assetTag: string;
  assetName: string;
  openId?: string;
  openNumber?: string;
  onRelease: () => void;
}) {
  const overdue = plan.nextDue < today;
  return (
    <Panel className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="font-medium">{plan.title}</p>
        <p className="mt-1 text-sm text-muted">
          <Link to="/assets/$assetId" params={{ assetId: plan.assetId }} className="text-fg hover:underline">
            {assetTag} · {assetName}
          </Link>
        </p>
        <p className={`mt-1 text-sm ${overdue ? "text-danger" : "text-muted"}`}>
          {dueLabel(plan.nextDue, today)} · {prettyDate(plan.nextDue)} · {plan.trade} · {hoursLabel(plan.estimatedHours)}
        </p>
      </div>
      {openId ? (
        <p className="text-sm text-muted">{openNumber} is already open</p>
      ) : (
        <Button variant={overdue ? "primary" : "secondary"} onClick={onRelease}>
          Release order
        </Button>
      )}
    </Panel>
  );
}

