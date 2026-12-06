import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageIntro, controlClass } from "@/components/cmms/bits";
import { NodeFilter } from "@/components/cmms/node-filter";
import { plansDueBetween, weeklyTradeLoad } from "@/lib/cmms/calendar";
import { addDaysISO, todayISO } from "@/lib/cmms/format";
import { useCmms } from "@/lib/cmms/store";

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function mondayOf(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  const dt = new Date(year, (month ?? 1) - 1, date ?? 1);
  const offset = (dt.getDay() + 6) % 7;
  return addDaysISO(day, -offset);
}

export function CalendarView() {
  const plans = useCmms((s) => s.plans);
  const assets = useCmms((s) => s.assets);
  const readings = useCmms((s) => s.meterReadings);
  const today = todayISO();
  const [cursor, setCursor] = useState(today.slice(0, 7));
  const [mode, setMode] = useState<"month" | "week">("month");
  const [trade, setTrade] = useState("");
  const [nodeId, setNodeId] = useState("");
  const trades = [...new Set(plans.map((plan) => plan.trade))].sort();
  const [year, month] = cursor.split("-").map(Number);
  const monthStart = iso(year, month - 1, 1);
  const monthEnd = iso(year, month - 1, new Date(year, month, 0).getDate());
  const weekStart = mondayOf(today);
  const from = mode === "month" ? monthStart : weekStart;
  const to = mode === "month" ? monthEnd : addDaysISO(weekStart, 6);
  const rows = useMemo(
    () => plansDueBetween(plans, assets, readings, from, to, today, trade, nodeId),
    [plans, assets, readings, from, to, today, trade, nodeId],
  );
  const load = weeklyTradeLoad(rows, mode === "week" ? weekStart : mondayOf(monthStart));

  useEffect(() => {
    document.title = "PM calendar · Alderline";
  }, []);

  const firstDow = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells = [...Array(firstDow).fill(""), ...Array.from({ length: days }, (_, index) => iso(year, month - 1, index + 1))];

  return (
    <div>
      <PageIntro
        kicker="Calendar"
        title="Preventive work by trade"
        lede="Calendar dates and meter forecasts. The load line is estimated hours for the week in view."
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex gap-2">
          <button type="button" className="min-h-11 rounded-md border border-border bg-surface px-3 text-sm" onClick={() => setMode("month")}>
            Month
          </button>
          <button type="button" className="min-h-11 rounded-md border border-border bg-surface px-3 text-sm" onClick={() => setMode("week")}>
            Week
          </button>
        </div>
        {mode === "month" ? (
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Month</span>
            <input className={controlClass} type="month" value={cursor} onChange={(e) => setCursor(e.target.value)} />
          </label>
        ) : null}
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Trade</span>
          <select className={controlClass} value={trade} onChange={(e) => setTrade(e.target.value)}>
            <option value="">All trades</option>
            {trades.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <NodeFilter id="calendar-location" value={nodeId} onChange={setNodeId} />
      </div>
      <p className="mb-3 text-sm text-muted">
        {load.length === 0
          ? "No hours in this week."
          : load.map((row) => `${row.trade} ${row.hours} h`).join(" · ")}
      </p>
      {mode === "month" ? (
        <div className="grid grid-cols-7 gap-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
            <p key={label} className="px-1 text-xs font-medium text-muted">
              {label}
            </p>
          ))}
          {cells.map((day, index) => (
            <div key={`${day}-${index}`} className="min-h-20 rounded-md border border-border bg-surface p-1 text-xs">
              <p className="font-mono text-muted">{day ? day.slice(8) : ""}</p>
              {rows
                .filter((row) => row.due === day)
                .map((row) => (
                  <Link
                    key={row.plan.id}
                    to="/assets/$assetId"
                    params={{ assetId: row.plan.assetId }}
                    className="mt-1 block truncate rounded bg-surface-2 px-1 py-0.5"
                  >
                    {row.plan.trade}: {row.plan.title}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      ) : (
        <ul className="grid gap-2">
          {rows.map((row) => (
            <li key={row.plan.id} className="rounded-lg border border-border bg-surface px-4 py-3 text-sm shadow-panel">
              <p className="font-mono text-xs text-muted">
                {row.due} · {row.plan.trade} · {row.plan.estimatedHours} h
              </p>
              <Link to="/assets/$assetId" params={{ assetId: row.plan.assetId }} className="font-medium hover:text-primary">
                {row.plan.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
