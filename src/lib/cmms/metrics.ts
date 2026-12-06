import { daysBetween, isOpenStatus, todayISO } from "@/lib/cmms/format";
import type { Asset, PmPlan, Recommendation, WorkOrder } from "@/lib/cmms/types";
import { SHOP_RATE } from "@/lib/cmms/types";

export function ageYears(installed: string, today = todayISO()) {
  return daysBetween(installed, today) / 365.25;
}

export function lifePct(asset: Asset, today = todayISO()) {
  if (asset.designLifeYears <= 0) return 0;
  return (ageYears(asset.installed, today) / asset.designLifeYears) * 100;
}

export function recommendation(asset: Asset, today = todayISO()): Recommendation {
  const life = lifePct(asset, today);
  if (asset.condition < 45 || life >= 100) return "Replace";
  if (asset.condition < 60 || life >= 85) return "Plan replace";
  if (asset.condition < 75 || life >= 70) return "Watch";
  return "Run";
}

export function woSpend(wo: WorkOrder) {
  return wo.partsCost + wo.laborHours * SHOP_RATE;
}

export function assetSpend(assetId: string, workOrders: WorkOrder[]) {
  return workOrders
    .filter((wo) => wo.assetId === assetId && wo.status === "completed")
    .reduce((sum, wo) => sum + woSpend(wo), 0);
}

export function openWorkFor(assetId: string, workOrders: WorkOrder[]) {
  return workOrders.filter((wo) => wo.assetId === assetId && isOpenStatus(wo.status));
}

export function nextPlan(assetId: string, plans: PmPlan[]) {
  return plans
    .filter((p) => p.assetId === assetId)
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))[0];
}

export type AreaHours = { area: string; hours: number };

export function downtimeByArea(
  workOrders: WorkOrder[],
  assets: Asset[],
  today = todayISO(),
  windowDays = 90,
): AreaHours[] {
  const map = new Map<string, number>();
  for (const wo of workOrders) {
    const stamp = wo.completedAt ?? wo.openedAt;
    if (daysBetween(stamp, today) > windowDays) continue;
    if (wo.downtimeHours <= 0) continue;
    const area = assets.find((a) => a.id === wo.assetId)?.area ?? "Other";
    map.set(area, (map.get(area) ?? 0) + wo.downtimeHours);
  }
  return [...map.entries()]
    .map(([area, hours]) => ({ area, hours: Math.round(hours * 10) / 10 }))
    .sort((a, b) => b.hours - a.hours);
}

export function downtimeSince(workOrders: WorkOrder[], today = todayISO(), windowDays = 30) {
  return workOrders.reduce((sum, wo) => {
    const stamp = wo.completedAt ?? wo.openedAt;
    if (daysBetween(stamp, today) > windowDays) return sum;
    return sum + wo.downtimeHours;
  }, 0);
}

export function meanResponseDays(workOrders: WorkOrder[], today = todayISO()) {
  const closed = workOrders.filter(
    (wo) =>
      wo.type === "corrective" &&
      wo.status === "completed" &&
      wo.completedAt &&
      daysBetween(wo.completedAt, today) <= 90,
  );
  if (closed.length === 0) return null;
  const total = closed.reduce(
    (sum, wo) => sum + daysBetween(wo.openedAt, wo.completedAt ?? wo.openedAt),
    0,
  );
  return total / closed.length;
}
