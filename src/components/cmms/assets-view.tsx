import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AssetBadge, controlClass, PageIntro } from "@/components/cmms/bits";
import { lifePct, nextPlan, recommendation } from "@/lib/cmms/metrics";
import { prettyDate } from "@/lib/cmms/format";
import { useCmms } from "@/lib/cmms/store";
import type { Area, AssetStatus, Criticality } from "@/lib/cmms/types";
import { AREAS } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const STATUS: Array<AssetStatus | "all"> = ["all", "down", "degraded", "running", "standby"];
const CRIT: Array<Criticality | "all"> = ["all", "A", "B", "C"];

function Chip({ on, children, onClick }: { on: boolean; children: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-3 text-sm font-medium",
        on ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg",
      )}
    >
      {children}
    </button>
  );
}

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
        return `${a.tag} ${a.name} ${a.system} ${a.area} ${a.manufacturer}`.toLowerCase().includes(q);
      })
      .sort((a, b) => rank[a.status] - rank[b.status] || crit[a.criticality] - crit[b.criticality] || a.tag.localeCompare(b.tag));
  }, [assets, query, area, status, criticality]);

  return (
    <div>
      <PageIntro kicker="Asset register" title="Tagged equipment" lede="Condition, life used, and the next plan on every asset at River Works." />
      <div className="grid gap-3">
        <input
          className={controlClass}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tag, name, or system"
          aria-label="Search assets"
        />
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="area-filter">
            Area
          </label>
          <select id="area-filter" className={`${controlClass} w-auto min-w-36`} value={area} onChange={(e) => setArea(e.target.value as Area | "all")}>
            <option value="all">All areas</option>
            {AREAS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {STATUS.map((item) => (
            <Chip key={item} on={status === item} onClick={() => setStatus(item)}>
              {item === "all" ? "Any status" : item[0].toUpperCase() + item.slice(1)}
            </Chip>
          ))}
          {CRIT.map((item) => (
            <Chip key={item} on={criticality === item} onClick={() => setCriticality(item)}>
              {item === "all" ? "Any class" : `Class ${item}`}
            </Chip>
          ))}
        </div>
      </div>

      <p className="mt-4 text-sm text-muted">
        {rows.length} {rows.length === 1 ? "asset" : "assets"}
      </p>

      <div className="mt-3 hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Asset register</caption>
          <thead className="border-b border-border text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Asset</th>
              <th className="px-3 py-3 font-medium">Area</th>
              <th className="px-3 py-3 font-medium">Class</th>
              <th className="px-3 py-3 font-medium">Status</th>
              <th className="px-3 py-3 font-medium">Condition</th>
              <th className="px-3 py-3 font-medium">Life used</th>
              <th className="px-4 py-3 font-medium">Next plan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((asset) => {
              const plan = nextPlan(asset.id, plans);
              const life = Math.round(lifePct(asset));
              return (
                <tr key={asset.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link to="/assets/$assetId" params={{ assetId: asset.id }} className="font-medium hover:underline">
                      {asset.tag}
                    </Link>
                    <p className="text-muted">{asset.name}</p>
                  </td>
                  <td className="px-3 py-3">{asset.area}</td>
                  <td className="px-3 py-3 font-mono">{asset.criticality}</td>
                  <td className="px-3 py-3">
                    <AssetBadge status={asset.status} />
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums">{asset.condition}</td>
                  <td className="px-3 py-3 font-mono tabular-nums">{life}%</td>
                  <td className="px-4 py-3 text-muted">{plan ? prettyDate(plan.nextDue) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="mt-3 grid gap-3 md:hidden">
        {rows.map((asset) => (
          <li key={asset.id}>
            <Link to="/assets/$assetId" params={{ assetId: asset.id }} className="block rounded-xl border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-muted">{asset.tag}</p>
                  <p className="font-semibold">{asset.name}</p>
                  <p className="text-sm text-muted">
                    {asset.area} · class {asset.criticality} · life {Math.round(lifePct(asset))}%
                  </p>
                </div>
                <AssetBadge status={asset.status} />
              </div>
              <p className="mt-2 text-sm text-muted">Call: {recommendation(asset)}</p>
            </Link>
          </li>
        ))}
      </ul>

      {rows.length === 0 ? <p className="mt-6 text-sm text-muted">Nothing on the register matches.</p> : null}
    </div>
  );
}
