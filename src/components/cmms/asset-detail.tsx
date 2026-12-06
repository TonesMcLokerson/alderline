import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AssetForm } from "@/components/cmms/asset-form";
import {
  AssetBadge,
  controlClass,
  EmptyNote,
  Meter,
  Panel,
  RecBadge,
  Segmented,
} from "@/components/cmms/bits";
import { StockFlag } from "@/components/cmms/stock-bits";
import { conditionTone, lifeTone } from "@/lib/cmms/bands";
import { Button } from "@/components/ui/button";
import { DowntimePanel } from "@/components/cmms/downtime-panel";
import { MetersPanel } from "@/components/cmms/meters-panel";
import { WoCard } from "@/components/cmms/wo-card";
import { dueLabel, hoursLabel, money, num, prettyDate, todayISO } from "@/lib/cmms/format";
import {
  ancestorChain,
  childrenOf,
  flattenTree,
  levelLabel,
  rollup,
  subtreeIds,
} from "@/lib/cmms/hierarchy";
import { ageYears, assetSpend, lifePct, recommendation } from "@/lib/cmms/metrics";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { AssetLevel, AssetStatus } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const STATUSES: AssetStatus[] = ["running", "degraded", "down", "standby"];

export function AssetDetail({ assetId }: { assetId: string }) {
  const assets = useCmms((s) => s.assets);
  const asset = assets.find((a) => a.id === assetId);
  const allPlans = useCmms((s) => s.plans);
  const allWork = useCmms((s) => s.workOrders);
  const setStatus = useCmms((s) => s.setAssetStatus);
  const moveAsset = useCmms((s) => s.moveAsset);
  const retireAsset = useCmms((s) => s.retireAsset);
  const deleteAsset = useCmms((s) => s.deleteAsset);
  const role = useCmms((s) => s.user?.role);
  const mayEdit = role ? can(role, "asset.edit") : false;
  const mayCreate = role ? can(role, "work.create") : false;
  const [includeChildren, setIncludeChildren] = useState(true);
  const [parentDraft, setParentDraft] = useState("");
  const [structureError, setStructureError] = useState("");
  const [editing, setEditing] = useState(false);
  const [addingChild, setAddingChild] = useState(false);
  const setCondition = useCmms((s) => s.setCondition);
  const logRuntime = useCmms((s) => s.logRuntime);
  const openComposer = useCmms((s) => s.openComposer);
  const [hours, setHours] = useState("");
  const [condition, setConditionDraft] = useState("");

  useEffect(() => {
    document.title = asset ? `${asset.tag} · Alderline` : "Asset · Alderline";
  }, [asset]);

  useEffect(() => {
    if (asset) {
      setConditionDraft(String(asset.condition));
      setParentDraft(asset.parentId ?? "");
    }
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
  const summary = rollup(assets, asset.id, allWork, allPlans, includeChildren, today);
  const spend = assetSpend(asset.id, allWork);
  const sortedWork = [...summary.workOrders].sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const chain = ancestorChain(assets, asset.id);
  const childCount = childrenOf(assets, asset.id).length;
  const blockedParents = new Set(subtreeIds(assets, asset.id, true));
  const parents = flattenTree(assets).filter((row) => !blockedParents.has(row.asset.id));
  const nextLevel = nextAssetLevel(asset.level ?? "machine");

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
      <nav aria-label="Location" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
        <Link to="/assets" className="inline-flex min-h-11 items-center font-medium text-primary">
          Register
        </Link>
        {chain.map((node, index) => (
          <span key={node.id} className="inline-flex min-h-11 items-center gap-1">
            <span className="text-muted" aria-hidden="true">
              /
            </span>
            {index === chain.length - 1 ? (
              <span className="font-medium">{node.name}</span>
            ) : (
              <Link
                to="/assets/$assetId"
                params={{ assetId: node.id }}
                className="font-medium text-primary"
              >
                {node.name}
              </Link>
            )}
          </span>
        ))}
      </nav>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted uppercase">
            {asset.tag}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-[1.75rem]">
            {asset.name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {levelLabel(asset.level ?? "machine")} · {asset.area} · {asset.system} · class{" "}
            {asset.criticality}
            {asset.retired ? " · retired" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AssetBadge status={asset.status} />
          <RecBadge value={call} />
        </div>
      </div>

      {mayCreate ? (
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
      ) : null}

      <Panel className="mt-4 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold">Branch</h2>
          <Segmented
            label="Roll-up"
            value={includeChildren ? "branch" : "node"}
            onChange={(value) => setIncludeChildren(value === "branch")}
            options={[
              { id: "branch", label: "Include children" },
              { id: "node", label: "This node only" },
            ]}
          />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border text-sm sm:grid-cols-3">
          {(
            [
              ["Open work", String(summary.open)],
              ["Overdue work", String(summary.overdue)],
              [
                "PM compliance",
                summary.pmCompliance === null
                  ? "No plans"
                  : `${Math.round(summary.pmCompliance * 100)}%`,
              ],
              ["Parts cost", money(summary.partsCost)],
              ["Labor cost", money(summary.laborCost)],
              ["Plans", `${summary.plans - summary.plansOverdue} on time / ${summary.plans}`],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="bg-surface px-3 py-2.5">
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                {label}
              </dt>
              <dd className="mt-0.5 font-mono tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          Costs are parts and labor on closed orders. The plans and work history below use the same
          choice.
        </p>
      </Panel>

      {mayEdit ? (
        <Panel className="mt-4 grid gap-3 p-4">
          <h2 className="text-base font-semibold">Place in the tree</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="secondary" onClick={() => setAddingChild(true)}>
              Add child
            </Button>
            {childCount === 0 ? (
              <Button
                variant="ghost"
                onClick={() => {
                  void deleteAsset(asset.id).then((message) => {
                    setStructureError(message ?? "");
                  });
                }}
              >
                Remove
              </Button>
            ) : null}
            {!asset.retired ? (
              <Button
                variant="ghost"
                onClick={() => {
                  void retireAsset(asset.id).then((message) => {
                    setStructureError(message ?? "");
                  });
                }}
              >
                Retire
              </Button>
            ) : null}
          </div>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              void moveAsset(asset.id, parentDraft || null).then((message) => {
                setStructureError(message ?? "");
              });
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Move this branch under</span>
              <select
                className={controlClass}
                value={parentDraft}
                onChange={(e) => setParentDraft(e.target.value)}
              >
                <option value="">Top level</option>
                {parents.map((row) => (
                  <option key={row.asset.id} value={row.asset.id}>
                    {`${"· ".repeat(row.depth)}${row.asset.tag} · ${row.asset.name}`}
                  </option>
                ))}
              </select>
            </label>
            <Button className="self-end" type="submit" variant="secondary">
              Move
            </Button>
          </form>
          {structureError ? (
            <p className="text-sm text-danger" role="alert">
              {structureError}
            </p>
          ) : null}
        </Panel>
      ) : null}

      {editing ? (
        <AssetForm
          initial={{
            id: asset.id,
            tag: asset.tag,
            name: asset.name,
            area: asset.area,
            system: asset.system,
            criticality: asset.criticality,
            status: asset.status,
            manufacturer: asset.manufacturer,
            model: asset.model,
            installed: asset.installed,
            designLifeYears: asset.designLifeYears,
            condition: asset.condition,
            runtimeHours: asset.runtimeHours,
            replacementCost: asset.replacementCost,
            parentId: asset.parentId ?? null,
            level: asset.level ?? "machine",
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
      {addingChild ? (
        <AssetForm
          initial={{
            tag: "",
            name: "",
            area: asset.area,
            system: asset.system,
            criticality: asset.criticality,
            status: "running",
            manufacturer: "",
            model: "",
            installed: today,
            designLifeYears: 20,
            condition: 80,
            runtimeHours: 0,
            replacementCost: 0,
            parentId: asset.id,
            level: nextLevel,
          }}
          onClose={() => setAddingChild(false)}
        />
      ) : null}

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
          {mayEdit ? (
            <>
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
            </>
          ) : null}
        </Panel>
      </div>

      {mayEdit ? (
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
      ) : null}

      <section className="mt-6">
        <h2 className="text-base font-semibold">Parts that fit</h2>
        <FittingParts assetId={asset.id} />
      </section>

      <MetersPanel assetId={asset.id} />
      <DowntimePanel assetId={asset.id} />

      <section className="mt-6">
        <h2 className="text-base font-semibold">Plans</h2>
        {summary.planList.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>No plan on this asset.</EmptyNote>
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
            {summary.planList.map((plan) => (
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
        <p className="mt-1 text-sm text-muted">{summary.open} open</p>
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

function nextAssetLevel(level: AssetLevel): AssetLevel {
  if (level === "site") return "area";
  if (level === "area") return "line";
  if (level === "line") return "machine";
  return "component";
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
