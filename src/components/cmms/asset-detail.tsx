import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import {
  AssetBadge,
  controlClass,
  EmptyNote,
  Meter,
  Panel,
  RecBadge,
} from "@/components/cmms/bits";
import { StockFlag } from "@/components/cmms/stock-bits";
import { conditionTone, lifeTone } from "@/lib/cmms/bands";
import { Button } from "@/components/ui/button";
import { WoCard } from "@/components/cmms/wo-card";
import { dueLabel, hoursLabel, money, num, prettyDate, todayISO } from "@/lib/cmms/format";
import { ageYears, assetSpend, lifePct, openWorkFor, recommendation } from "@/lib/cmms/metrics";
import { useCmms } from "@/lib/cmms/store";
import type { AssetStatus } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const STATUSES: AssetStatus[] = ["running", "degraded", "down", "standby"];

export function AssetDetail({ assetId }: { assetId: string }) {
  const asset = useCmms((s) => s.assets.find((a) => a.id === assetId));
  const allPlans = useCmms((s) => s.plans);
  const allWork = useCmms((s) => s.workOrders);
  const plans = allPlans.filter((p) => p.assetId === assetId);
  const work = allWork.filter((wo) => wo.assetId === assetId);
  const setStatus = useCmms((s) => s.setAssetStatus);
  const setCondition = useCmms((s) => s.setCondition);
  const logRuntime = useCmms((s) => s.logRuntime);
  const openComposer = useCmms((s) => s.openComposer);
  const [hours, setHours] = useState("");
  const [condition, setConditionDraft] = useState("");

  useEffect(() => {
    document.title = asset ? `${asset.tag} · Alderline` : "Asset · Alderline";
  }, [asset]);

  useEffect(() => {
    if (asset) setConditionDraft(String(asset.condition));
  }, [asset]);

  if (!asset) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center">
        <h1 className="text-2xl font-semibold">Not on the register</h1>
        <p className="mt-2 text-sm text-muted">That tag is not in the River Works ledger.</p>
        <Link
          to="/assets"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary"
        >
          Back to assets
        </Link>
      </div>
    );
  }

  const today = todayISO();
  const life = lifePct(asset, today);
  const call = recommendation(asset, today);
  const spend = assetSpend(asset.id, work);
  const open = openWorkFor(asset.id, work);
  const sortedWork = [...work].sort((a, b) => b.openedAt.localeCompare(a.openedAt));

  const facts = [
    ["Maker", asset.manufacturer],
    ["Model", asset.model],
    ["Installed", prettyDate(asset.installed)],
    ["Design life", `${asset.designLifeYears} years`],
    ["Age", `${num(ageYears(asset.installed, today), 1)} years`],
    ["Runtime", `${num(asset.runtimeHours)} h`],
    ["Replacement", money(asset.replacementCost)],
    ["Maint. spend", money(spend)],
  ] as const;

  return (
    <div>
      <Link
        to="/assets"
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Asset register
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
            {asset.tag}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-[1.75rem]">
            {asset.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {asset.area} · {asset.system} · class {asset.criticality}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AssetBadge status={asset.status} />
          <RecBadge value={call} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={() =>
            openComposer({
              assetId: asset.id,
              type: "corrective",
              priority: asset.criticality === "A" ? "high" : "medium",
            })
          }
        >
          Log break-fix
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            openComposer({ assetId: asset.id, type: "inspection", priority: "medium" })
          }
        >
          Log inspection
        </Button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel className="p-4">
          <h2 className="text-base font-semibold">Identity</h2>
          <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border text-sm">
            {facts.map(([label, value]) => (
              <div key={label} className="bg-surface px-3 py-2.5">
                <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {label}
                </dt>
                <dd
                  className={cn(
                    "mt-0.5",
                    label === "Age" ||
                      label === "Runtime" ||
                      label === "Replacement" ||
                      label === "Maint. spend"
                      ? "font-mono tabular-nums"
                      : "font-medium",
                  )}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            Spend is parts plus labor at $95 an hour on closed orders in this ledger.
          </p>
        </Panel>
        <Panel className="grid gap-4 p-4">
          <h2 className="text-base font-semibold">Life and condition</h2>
          <Meter value={life} label="Design life used" tone={lifeTone(life)} />
          <Meter
            value={asset.condition}
            label="Condition index"
            tone={conditionTone(asset.condition)}
          />
          <p className="text-sm leading-relaxed text-muted">
            {call === "Replace"
              ? "Condition or age says this asset should come out of service."
              : call === "Plan replace"
                ? "Put it on the capital list. It will not make another full cycle cleanly."
                : call === "Watch"
                  ? "Still in service, but it wants a closer look this year."
                  : "Inside its life and holding condition. Keep the plan."}
          </p>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(hours);
              if (n > 0) {
                void logRuntime(asset.id, n);
                setHours("");
              }
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Add runtime hours</span>
              <input
                className={controlClass}
                inputMode="decimal"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="Hours since last reading"
              />
            </label>
            <Button className="self-end" type="submit">
              Log
            </Button>
          </form>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(condition);
              if (Number.isFinite(n)) void setCondition(asset.id, n);
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Set condition, 0–100</span>
              <input
                className={controlClass}
                inputMode="numeric"
                value={condition}
                onChange={(e) => setConditionDraft(e.target.value)}
              />
            </label>
            <Button className="self-end" type="submit" variant="secondary">
              Save
            </Button>
          </form>
        </Panel>
      </div>

      <Panel className="mt-4 p-4">
        <h2 className="text-base font-semibold">Operating status</h2>
        <div
          className="mt-3 inline-flex max-w-full flex-wrap gap-px overflow-hidden rounded-md border border-border bg-border"
          role="group"
          aria-label="Operating status"
        >
          {STATUSES.map((status) => (
            <Button
              key={status}
              variant={asset.status === status ? "primary" : "secondary"}
              className="rounded-none border-0"
              onClick={() => {
                void setStatus(asset.id, status);
              }}
            >
              {status[0].toUpperCase() + status.slice(1)}
            </Button>
          ))}
        </div>
      </Panel>

      <section className="mt-6">
        <h2 className="text-base font-semibold">Parts that fit</h2>
        <FittingParts assetId={asset.id} />
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold">Plans</h2>
        {plans.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No plan on this asset.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
            {plans.map((plan) => (
              <li
                key={plan.id}
                className="border-b border-border px-4 py-3 text-sm last:border-b-0"
              >
                <p className="font-medium">{plan.title}</p>
                <p className="mt-1 text-muted">
                  Every {plan.intervalDays} days · {plan.trade} · {hoursLabel(plan.estimatedHours)}{" "}
                  · {dueLabel(plan.nextDue, today)}
                </p>
                <p className="mt-1 text-muted">Last done {prettyDate(plan.lastDone)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-base font-semibold">Work history</h2>
        <p className="mt-1 text-sm text-muted">{open.length} open</p>
        <div className="mt-3 grid gap-3">
          {sortedWork.map((wo) => (
            <WoCard key={wo.id} wo={wo} />
          ))}
          {sortedWork.length === 0 ? <EmptyNote>No work orders yet.</EmptyNote> : null}
        </div>
      </section>
    </div>
  );
}

function FittingParts({ assetId }: { assetId: string }) {
  const catalog = useCmms((s) => s.parts);
  const parts = catalog.filter((part) => part.assetIds.includes(assetId));
  if (parts.length === 0) {
    return (
      <div className="mt-3">
        <EmptyNote>No storeroom part is linked to this asset.</EmptyNote>
      </div>
    );
  }
  return (
    <ul className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
      {parts.map((part) => (
        <li
          key={part.id}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0"
        >
          <div>
            <Link
              to="/parts/$partId"
              params={{ partId: part.id }}
              className="font-mono text-sm font-medium hover:text-primary"
            >
              {part.number}
            </Link>
            <p className="text-sm text-muted">
              {part.description} · {part.bin} · {part.onHand} on hand
            </p>
          </div>
          <StockFlag part={part} />
        </li>
      ))}
    </ul>
  );
}
