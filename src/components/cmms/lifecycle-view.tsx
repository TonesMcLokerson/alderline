import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  AssetBadge,
  ClassMark,
  EmptyNote,
  MiniMeter,
  PageIntro,
  RecBadge,
  Segmented,
  Stat,
  tdClass,
  thClass,
} from "@/components/cmms/bits";
import { conditionTone, lifeTone } from "@/lib/cmms/bands";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/cmms/bits";
import { watchReasons } from "@/lib/cmms/capital";
import { addDaysISO, money, num, prettyDate, todayISO } from "@/lib/cmms/format";
import { downloadCsv, toCsv } from "@/lib/cmms/reports";
import { ageYears, assetSpend, lifePct, recommendation } from "@/lib/cmms/metrics";
import { can } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";
import type { Recommendation } from "@/lib/cmms/types";
import { cn } from "@/lib/utils";

const FILTERS: Array<Recommendation | "All"> = ["All", "Replace", "Plan replace", "Watch", "Run"];
const RANK: Record<Recommendation, number> = { Replace: 0, "Plan replace": 1, Watch: 2, Run: 3 };

export function LifecycleView() {
  const assets = useCmms((s) => s.assets);
  const workOrders = useCmms((s) => s.workOrders);
  const events = useCmms((s) => s.downtimeEvents);
  const notes = useCmms((s) => s.capitalNotes);
  const role = useCmms((s) => s.user?.role);
  const saveCapitalNote = useCmms((s) => s.saveCapitalNote);
  const mayEdit = role ? can(role, "asset.edit") : false;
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
        watch: watchReasons(
          asset,
          workOrders,
          events,
          `${addDaysISO(today, -90)}T00:00:00Z`,
          `${today}T23:59:59Z`,
          today,
        ),
        note: notes.find((item) => item.assetId === asset.id),
      }))
      .sort((a, b) => RANK[a.call] - RANK[b.call] || b.life - a.life);
  }, [assets, workOrders, events, notes, today]);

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
        lede="Age against design life, repair cost against replacement value, failure count, and availability over 90 days. Planners can note a target year."
        action={
          <div className="flex gap-2 print:hidden">
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(
                  "capital-watchlist.csv",
                  toCsv(
                    ["Tag", "Name", "Call", "Failures", "Availability", "Spend", "Replacement", "Note", "Target year"],
                    shown.map((row) => [
                      row.asset.tag,
                      row.asset.name,
                      row.call,
                      row.watch.failures,
                      row.watch.availability == null ? "" : Math.round(row.watch.availability * 100),
                      Math.round(row.spend),
                      row.asset.replacementCost,
                      row.note?.note ?? "",
                      row.note?.targetYear ?? "",
                    ]),
                  ),
                )
              }
            >
              Export CSV
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              Print
            </Button>
          </div>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Replace now"
          value={String(counts.Replace)}
          tone={counts.Replace > 0 ? "danger" : "good"}
        />
        <Stat
          label="On the capital list"
          value={String(counts["Plan replace"])}
          tone={counts["Plan replace"] > 0 ? "warn" : "neutral"}
        />
        <Stat label="Watch" value={String(counts.Watch)} tone="info" />
        <Stat
          label="Replacement exposure"
          value={money(exposure)}
          detail="Replace plus plan-replace assets"
        />
      </div>

      <div className="mt-4">
        <Segmented
          label="Lifecycle call"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((item) => ({ id: item, label: item }))}
        />
      </div>

      <div className="mt-4 hidden overflow-x-auto rounded-lg border border-border bg-surface shadow-panel xl:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Lifecycle watchlist</caption>
          <thead>
            <tr>
              <th className={cn(thClass, "px-4")}>Asset</th>
              <th className={thClass}>Installed</th>
              <th className={cn(thClass, "text-right")}>Age</th>
              <th className={cn(thClass, "text-right")}>Life used</th>
              <th className={cn(thClass, "text-right")}>Condition</th>
              <th className={cn(thClass, "text-right")}>Spend</th>
              <th className={cn(thClass, "text-right")}>Replace</th>
              <th className={cn(thClass, "text-right")}>Failures</th>
              <th className={cn(thClass, "text-right")}>Availability</th>
              <th className={cn(thClass, "px-4")}>Call</th>
              <th className={cn(thClass, "px-4")}>Note</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.asset.id} className="hover:bg-surface-2/80">
                <td className={cn(tdClass, "px-4")}>
                  <Link
                    to="/assets/$assetId"
                    params={{ assetId: row.asset.id }}
                    className="font-mono text-sm font-medium tracking-tight hover:text-primary"
                  >
                    {row.asset.tag}
                  </Link>
                  <p className="text-muted">{row.asset.name}</p>
                </td>
                <td className={tdClass}>{prettyDate(row.asset.installed)}</td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {num(row.age, 1)} y
                </td>
                <td className={cn(tdClass, "text-right")}>
                  <MiniMeter value={row.life} tone={lifeTone(row.life)} />
                </td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  <span className={conditionText(row.asset.condition)}>{row.asset.condition}</span>
                </td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {money(row.spend)}
                </td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {money(row.asset.replacementCost)}
                </td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>{row.watch.failures}</td>
                <td className={cn(tdClass, "text-right font-mono tabular-nums")}>
                  {row.watch.availability == null ? "—" : `${Math.round(row.watch.availability * 100)}%`}
                </td>
                <td className={cn(tdClass, "px-4")}>
                  <RecBadge value={row.call} />
                </td>
                <td className={cn(tdClass, "px-4")}>
                  {mayEdit ? (
                    <NoteField
                      note={row.note?.note ?? ""}
                      year={row.note?.targetYear ? String(row.note.targetYear) : ""}
                      onSave={(note, year) =>
                        void saveCapitalNote({
                          assetId: row.asset.id,
                          note,
                          targetYear: Number(year) || undefined,
                        })
                      }
                    />
                  ) : (
                    <span className="text-sm text-muted">
                      {row.note?.note || "—"}
                      {row.note?.targetYear ? ` · ${row.note.targetYear}` : ""}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:hidden">
        {shown.map((row) => (
          <li
            key={row.asset.id}
            className="rounded-lg border border-border bg-surface p-4 shadow-panel"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  to="/assets/$assetId"
                  params={{ assetId: row.asset.id }}
                  className="font-mono text-sm font-semibold"
                >
                  {row.asset.tag}
                </Link>
                <p className="text-sm text-muted">{row.asset.name}</p>
              </div>
              <RecBadge value={row.call} />
            </div>
            <p className="mt-2 text-sm text-muted">
              {Math.round(row.life)}% of life · {row.watch.failures} failures ·{" "}
              {row.watch.availability == null ? "availability —" : `${Math.round(row.watch.availability * 100)}% up`} ·{" "}
              {money(row.asset.replacementCost)}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <ClassMark value={row.asset.criticality} />
              <AssetBadge status={row.asset.status} />
            </div>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>No assets in this call.</EmptyNote>
        </div>
      ) : null}
    </div>
  );
}

function NoteField({
  note,
  year,
  onSave,
}: {
  note: string;
  year: string;
  onSave: (note: string, year: string) => void;
}) {
  const [text, setText] = useState(note);
  const [target, setTarget] = useState(year);
  return (
    <form
      className="flex min-w-48 flex-wrap gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text, target);
      }}
    >
      <input className={controlClass} value={text} aria-label="Capital note" onChange={(e) => setText(e.target.value)} />
      <input
        className={cn(controlClass, "w-24")}
        inputMode="numeric"
        value={target}
        aria-label="Target year"
        placeholder="Year"
        onChange={(e) => setTarget(e.target.value)}
      />
      <Button type="submit" variant="secondary" size="sm">
        Save
      </Button>
    </form>
  );
}

function conditionText(value: number) {
  const tone = conditionTone(value);
  if (tone === "danger") return "text-danger";
  if (tone === "warn") return "text-warn";
  if (tone === "good") return "text-good";
  return "text-fg";
}
