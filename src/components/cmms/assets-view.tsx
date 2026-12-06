import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AssetBadge,
  ClassMark,
  controlClass,
  EmptyNote,
  MiniMeter,
  PageIntro,
  SearchField,
  Segmented,
  tdClass,
  thClass,
} from "@/components/cmms/bits";
import { conditionTone, lifeTone } from "@/lib/cmms/bands";
import { lifePct, nextPlan, recommendation } from "@/lib/cmms/metrics";
import { prettyDate } from "@/lib/cmms/format";
import { useCmms } from "@/lib/cmms/store";
import type { Area, AssetStatus, Criticality } from "@/lib/cmms/types";
import { AREAS } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const STATUS: Array<AssetStatus | "all"> = ["all", "down", "degraded", "running", "standby"];
const CRIT: Array<Criticality | "all"> = ["all", "A", "B", "C"];

export function AssetsView() {
  const assets = useCmms((s) => s.assets);
  const plans = useCmms((s) => s.plans);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<Area | "all">("all");
  const [status, setStatus] = useState<AssetStatus | "all">("all");
  const [criticality, setCriticality] = useState<Criticality | "all">("all");

  useEffect(() => {
    document.title = "Assets · Alderline";
  }, []);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rank = { down: 0, degraded: 1, standby: 2, running: 3 };
    const crit = { A: 0, B: 1, C: 2 };
    return assets
      .filter((a) => (area === "all" ? true : a.area === area))
      .filter((a) => (status === "all" ? true : a.status === status))
      .filter((a) => (criticality === "all" ? true : a.criticality === criticality))
      .filter((a) => {
        if (!q) return true;
        return `${a.tag} ${a.name} ${a.system} ${a.area} ${a.manufacturer}`
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] ||
          crit[a.criticality] - crit[b.criticality] ||
          a.tag.localeCompare(b.tag),
      );
  }, [assets, query, area, status, criticality]);

  return (
    <div>
      <PageIntro
        kicker="Asset register"
        title="Tagged equipment"
        lede="Condition, life used, and the next plan on every asset at River Works."
      />
      <div className="grid gap-3">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search tag, name, or system"
          label="Search assets"
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="area-filter">
            Area
          </label>
          <select
            id="area-filter"
            className={cn(controlClass, "w-full sm:w-auto sm:min-w-40")}
            value={area}
            onChange={(e) => setArea(e.target.value as Area | "all")}
          >
            <option value="all">All areas</option>
            {AREAS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <Segmented
            label="Status"
            value={status}
            onChange={setStatus}
            options={STATUS.map((item) => ({
              id: item,
              label: item === "all" ? "Any status" : item[0].toUpperCase() + item.slice(1),
            }))}
          />
          <Segmented
            label="Criticality"
            value={criticality}
            onChange={setCriticality}
            options={CRIT.map((item) => ({
              id: item,
              label: item === "all" ? "Any class" : `Class ${item}`,
            }))}
          />
        </div>
      </div>

      <p className="mt-4 text-sm text-muted">
        {rows.length} {rows.length === 1 ? "asset" : "assets"}
      </p>

      <div className="mt-3 hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-panel xl:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Asset register</caption>
          <thead>
            <tr>
              <th className={cn(thClass, "px-4")}>Asset</th>
              <th className={thClass}>Area</th>
              <th className={thClass}>Class</th>
              <th className={thClass}>Status</th>
              <th className={cn(thClass, "text-right")}>Condition</th>
              <th className={cn(thClass, "text-right")}>Life used</th>
              <th className={cn(thClass, "px-4")}>Next plan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((asset) => {
              const plan = nextPlan(asset.id, plans);
              const life = lifePct(asset);
              return (
                <tr key={asset.id} className="hover:bg-surface-2/80">
                  <td className={cn(tdClass, "px-4")}>
                    <Link
                      to="/assets/$assetId"
                      params={{ assetId: asset.id }}
                      className="font-mono text-sm font-medium tracking-tight hover:text-primary"
                    >
                      {asset.tag}
                    </Link>
                    <p className="text-muted">{asset.name}</p>
                  </td>
                  <td className={tdClass}>{asset.area}</td>
                  <td className={tdClass}>
                    <ClassMark value={asset.criticality} />
                  </td>
                  <td className={tdClass}>
                    <AssetBadge status={asset.status} />
                  </td>
                  <td className={cn(tdClass, "text-right")}>
                    <span className="inline-flex items-center justify-end gap-2">
                      <span
                        className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-2"
                        aria-hidden="true"
                      >
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            barClass(conditionTone(asset.condition)),
                          )}
                          style={{ width: `${asset.condition}%` }}
                        />
                      </span>
                      <span className="font-mono tabular-nums">{asset.condition}</span>
                    </span>
                  </td>
                  <td className={cn(tdClass, "text-right")}>
                    <MiniMeter value={life} tone={lifeTone(life)} />
                  </td>
                  <td className={cn(tdClass, "px-4 text-muted")}>
                    {plan ? prettyDate(plan.nextDue) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:hidden">
        {rows.map((asset) => {
          const plan = nextPlan(asset.id, plans);
          return (
            <li key={asset.id}>
              <Link
                to="/assets/$assetId"
                params={{ assetId: asset.id }}
                className="block h-full rounded-lg border border-border bg-surface p-4 shadow-panel"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted">{asset.tag}</p>
                    <p className="font-semibold">{asset.name}</p>
                    <p className="text-sm text-muted">
                      {asset.area} · class {asset.criticality} · condition {asset.condition} · life{" "}
                      {Math.round(lifePct(asset))}%
                    </p>
                  </div>
                  <AssetBadge status={asset.status} />
                </div>
                <p className="mt-2 text-sm text-muted">
                  Call: {recommendation(asset)}
                  {plan ? ` · next plan ${prettyDate(plan.nextDue)}` : ""}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>

      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>Nothing on the register matches.</EmptyNote>
        </div>
      ) : null}
    </div>
  );
}

function barClass(tone: "primary" | "good" | "warn" | "danger") {
  if (tone === "danger") return "bg-danger";
  if (tone === "warn") return "bg-warn";
  if (tone === "good") return "bg-good";
  return "bg-primary";
}
