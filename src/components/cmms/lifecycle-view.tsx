import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AssetBadge, PageIntro, Panel, RecBadge } from "@/components/cmms/bits";
import { money, num, prettyDate, todayISO } from "@/lib/cmms/format";
import { ageYears, assetSpend, lifePct, recommendation } from "@/lib/cmms/metrics";
import { useCmms } from "@/lib/cmms/store";
import type { Recommendation } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const FILTERS: Array<Recommendation | "All"> = ["All", "Replace", "Plan replace", "Watch", "Run"];
const RANK: Record<Recommendation, number> = { Replace: 0, "Plan replace": 1, Watch: 2, Run: 3 };

export function LifecycleView() {
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const [filter, setFilter] = useState<Recommendation | "All">("All");
  const today = todayISO();

  useEffect(() => {
    document.title = "Lifecycle · Alderline";
  }, []);

  const rows = useMemo(() => {
    return assets
      .map((asset) => ({
        asset,
        life: lifePct(asset, today),
        age: ageYears(asset.installed, today),
        call: recommendation(asset, today),
        spend: assetSpend(asset.id, workOrders),
      }))
      .sort((a, b) => RANK[a.call] - RANK[b.call] || b.life - a.life);
  }, [assets, workOrders, today]);

  const shown = filter === "All" ? rows : rows.filter((row) => row.call === filter);
  const capital = rows.filter((row) => row.call === "Replace" || row.call === "Plan replace");
  const exposure = capital.reduce((sum, row) => sum + row.asset.replacementCost, 0);
  const counts = {
    Replace: rows.filter((r) => r.call === "Replace").length,
    "Plan replace": rows.filter((r) => r.call === "Plan replace").length,
    Watch: rows.filter((r) => r.call === "Watch").length,
    Run: rows.filter((r) => r.call === "Run").length,
  };

  return (
    <div>
      <PageIntro
        kicker="Lifecycle"
        title="What to run, and what to replace"
        lede="A call from age against design life and the condition index. Replace under 45 condition or past design life. Plan replace under 60 or past 85% of life."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel>
          <p className="text-sm text-muted">Replace now</p>
          <p className="mt-2 font-mono text-2xl tabular-nums">{counts.Replace}</p>
        </Panel>
        <Panel>
          <p className="text-sm text-muted">On the capital list</p>
          <p className="mt-2 font-mono text-2xl tabular-nums">{counts["Plan replace"]}</p>
        </Panel>
        <Panel>
          <p className="text-sm text-muted">Watch</p>
          <p className="mt-2 font-mono text-2xl tabular-nums">{counts.Watch}</p>
        </Panel>
        <Panel>
          <p className="text-sm text-muted">Replacement exposure</p>
          <p className="mt-2 font-mono text-2xl tabular-nums">{money(exposure)}</p>
          <p className="mt-1 text-xs text-muted">Replace plus plan-replace assets</p>
        </Panel>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={cn(
              "min-h-11 rounded-full border px-3 text-sm font-medium",
              filter === item ? "border-primary bg-primary text-primary-fg" : "border-border bg-surface text-fg",
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 hidden overflow-hidden rounded-xl border border-border bg-surface md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Lifecycle watchlist</caption>
          <thead className="border-b border-border text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Asset</th>
              <th className="px-3 py-3 font-medium">Installed</th>
              <th className="px-3 py-3 font-medium">Age</th>
              <th className="px-3 py-3 font-medium">Life used</th>
              <th className="px-3 py-3 font-medium">Condition</th>
              <th className="px-3 py-3 font-medium">Spend</th>
              <th className="px-3 py-3 font-medium">Replace</th>
              <th className="px-4 py-3 font-medium">Call</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.asset.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  <Link to="/assets/$assetId" params={{ assetId: row.asset.id }} className="font-medium hover:underline">
                    {row.asset.tag}
                  </Link>
                  <p className="text-muted">{row.asset.name}</p>
                </td>
                <td className="px-3 py-3">{prettyDate(row.asset.installed)}</td>
                <td className="px-3 py-3 font-mono tabular-nums">{num(row.age, 1)} y</td>
                <td className="px-3 py-3 font-mono tabular-nums">{Math.round(row.life)}%</td>
                <td className="px-3 py-3 font-mono tabular-nums">{row.asset.condition}</td>
                <td className="px-3 py-3 font-mono tabular-nums">{money(row.spend)}</td>
                <td className="px-3 py-3 font-mono tabular-nums">{money(row.asset.replacementCost)}</td>
                <td className="px-4 py-3">
                  <RecBadge value={row.call} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 grid gap-3 md:hidden">
        {shown.map((row) => (
          <li key={row.asset.id} className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link to="/assets/$assetId" params={{ assetId: row.asset.id }} className="font-semibold">
                  {row.asset.tag}
                </Link>
                <p className="text-sm text-muted">{row.asset.name}</p>
              </div>
              <RecBadge value={row.call} />
            </div>
            <p className="mt-2 text-sm text-muted">
              {Math.round(row.life)}% of life · condition {row.asset.condition} · {money(row.asset.replacementCost)}
            </p>
            <div className="mt-2">
              <AssetBadge status={row.asset.status} />
            </div>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? <p className="mt-6 text-sm text-muted">No assets in this call.</p> : null}
    </div>
  );
}
