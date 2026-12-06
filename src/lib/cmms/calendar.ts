import { addDaysISO } from "@/lib/cmms/format";
import { subtreeIds } from "@/lib/cmms/hierarchy";
import { forecastMeter, planDueDate } from "@/lib/cmms/meters";
import type { Asset, MeterReading, PmPlan } from "@/lib/cmms/types";

export function dueOn(plan: PmPlan, readings: MeterReading[], today: string) {
  const history = readings.filter((reading) => reading.meterId === plan.meterId);
  const forecast =
    plan.meterId && plan.meterInterval
      ? forecastMeter(history, plan.meterInterval, plan.lastMeter, today)
      : null;
  return planDueDate(plan, forecast?.date ?? null);
}

export function plansDueBetween(
  plans: PmPlan[],
  assets: Asset[],
  readings: MeterReading[],
  from: string,
  to: string,
  today: string,
  trade: string,
  nodeId: string,
) {
  const scope = nodeId ? new Set(subtreeIds(assets, nodeId, true)) : null;
  return plans
    .map((plan) => ({ plan, due: dueOn(plan, readings, today) }))
    .filter((row) => row.due >= from && row.due <= to)
    .filter((row) => (trade ? row.plan.trade === trade : true))
    .filter((row) => (scope ? scope.has(row.plan.assetId) : true))
    .sort((a, b) => a.due.localeCompare(b.due) || a.plan.title.localeCompare(b.plan.title));
}

export function weeklyTradeLoad(
  rows: Array<{ plan: PmPlan; due: string }>,
  weekStart: string,
) {
  const end = addDaysISO(weekStart, 6);
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.due < weekStart || row.due > end) continue;
    map.set(row.plan.trade, (map.get(row.plan.trade) ?? 0) + row.plan.estimatedHours);
  }
  return [...map.entries()]
    .map(([trade, hours]) => ({ trade, hours }))
    .sort((a, b) => b.hours - a.hours || a.trade.localeCompare(b.trade));
}
