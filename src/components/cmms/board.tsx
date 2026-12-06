import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { AssetBadge, PageIntro, Panel, PriorityBadge, Stat } from "@/components/cmms/bits";
import { DowntimeChart } from "@/components/cmms/downtime-chart";
import { dueLabel, hoursLabel, num, todayISO, addDaysISO } from "@/lib/cmms/format";
import { downtimeByArea, downtimeSince, meanResponseDays } from "@/lib/cmms/metrics";
import { useCmms } from "@/lib/cmms/store";
import { isOpenStatus } from "@/lib/cmms/format";

export function Board() {
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const plans = useCmms((s) => s.plans);
  const technicians = useCmms((s) => s.technicians);
  const today = todayISO();

  useEffect(() => {
    document.title = "Shift board · Alderline";
  }, []);

  const down = assets.filter((a) => a.status === "down");
  const degraded = assets.filter((a) => a.status === "degraded");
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
    .filter((wo) => isOpenStatus(wo.status) && (wo.priority === "emergency" || wo.priority === "high"))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  return (
    <div>
      <PageIntro
        kicker="Shift board"
        title="What cannot wait"
        lede="Down assets, open break-fixes, and maintenance that has already slipped past its date."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Not healthy"
          value={String(down.length + degraded.length)}
          detail={`${down.length} down · ${degraded.length} degraded`}
        />
        <Stat label="Open break-fix" value={String(breakFix.length)} detail={`${hotWork.filter((w) => w.type === "corrective").length} high or emergency`} />
        <Stat label="Overdue plans" value={String(overduePlans.length)} detail="Preventive work past its date" />
        <Stat
          label="Downtime, 30 days"
          value={hoursLabel(Math.round(downtime * 10) / 10)}
          detail={response == null ? "No closed break-fix in 90 days" : `Mean close ${num(response, 1)} days`}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Panel className="lg:col-span-3">
          <h2 className="text-base font-semibold">Needs a decision</h2>
          <ul className="mt-3 divide-y divide-border">
            {attentionAssets.map((asset) => (
              <li key={asset.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <Link to="/assets/$assetId" params={{ assetId: asset.id }} className="font-medium hover:underline">
                    {asset.tag}
                  </Link>
                  <p className="text-sm text-muted">
                    {asset.name} · {asset.area} · criticality {asset.criticality}
                  </p>
                </div>
                <AssetBadge status={asset.status} />
              </li>
            ))}
            {attentionAssets.length === 0 ? <li className="py-3 text-sm text-muted">Every asset is running or on standby.</li> : null}
          </ul>
          <h3 className="mt-2 text-sm font-semibold">Priority work still open</h3>
          <ul className="mt-1 divide-y divide-border">
            {hotWork.map((wo) => {
              const asset = assets.find((a) => a.id === wo.assetId);
              return (
                <li key={wo.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{wo.title}</p>
                    <p className="text-sm text-muted">
                      {wo.number} · {asset?.tag} · {wo.assignee} · {dueLabel(wo.dueAt, today)}
                    </p>
                  </div>
                  <PriorityBadge priority={wo.priority} />
                </li>
              );
            })}
            {hotWork.length === 0 ? <li className="py-3 text-sm text-muted">No high or emergency orders open.</li> : null}
          </ul>
        </Panel>

        <Panel className="lg:col-span-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Due this week</h2>
            <Link to="/schedule" className="text-sm font-medium text-primary">
              Schedule
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-border">
            {dueWeek.map((plan) => {
              const asset = assets.find((a) => a.id === plan.assetId);
              return (
                <li key={plan.id} className="py-3">
                  <p className="font-medium">{plan.title}</p>
                  <p className="text-sm text-muted">
                    {asset?.tag} · {plan.trade} · {dueLabel(plan.nextDue, today)}
                  </p>
                </li>
              );
            })}
            {dueWeek.length === 0 ? <li className="py-3 text-sm text-muted">Nothing due in the next seven days.</li> : null}
          </ul>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Panel className="lg:col-span-3">
          <h2 className="text-base font-semibold">Downtime by area, 90 days</h2>
          <p className="mt-1 text-sm text-muted">Hours logged on work orders, including jobs still open.</p>
          <div className="mt-3">
            <DowntimeChart data={chart} />
          </div>
        </Panel>
        <Panel className="lg:col-span-2">
          <h2 className="text-base font-semibold">Crew load</h2>
          <p className="mt-1 text-sm text-muted">Open orders on each person.</p>
          <ul className="mt-3 divide-y divide-border">
            {technicians.map((tech) => {
              const load = workOrders.filter((wo) => wo.assignee === tech.name && isOpenStatus(wo.status));
              return (
                <li key={tech.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{tech.name}</p>
                    <p className="text-sm text-muted">
                      {tech.trade} · {tech.shift}
                    </p>
                  </div>
                  <p className="font-mono text-lg tabular-nums">{load.length}</p>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

