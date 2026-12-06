import { availabilityRatio } from "@/lib/cmms/downtime";
import { assetSpend, lifePct, recommendation } from "@/lib/cmms/metrics";
import type { Asset, CapitalNote, DowntimeEvent, WorkOrder } from "@/lib/cmms/types";

export function ensureCapital<T extends object>(data: T & { capitalNotes?: unknown }) {
  return {
    ...data,
    capitalNotes: Array.isArray(data.capitalNotes) ? data.capitalNotes : [],
  };
}

export function watchReasons(
  asset: Asset,
  workOrders: WorkOrder[],
  events: DowntimeEvent[],
  from: string,
  to: string,
  today: string,
) {
  const failures = workOrders.filter(
    (wo) => wo.assetId === asset.id && wo.type === "corrective" && wo.status === "completed",
  ).length;
  const spend = assetSpend(asset.id, workOrders);
  const life = lifePct(asset, today);
  const call = recommendation(asset, today);
  const availability = availabilityRatio(
    events.filter((event) => event.assetId === asset.id),
    from,
    to,
  );
  const repairShare = asset.replacementCost > 0 ? spend / asset.replacementCost : null;
  const reasons: string[] = [];
  if (call === "Replace" || call === "Plan replace") reasons.push(call);
  if (repairShare != null && repairShare >= 0.5) reasons.push("Repair cost is half the replacement value");
  if (failures >= 3) reasons.push(`${failures} failures`);
  if (availability != null && availability < 0.9) reasons.push("Availability under 90%");
  return { failures, spend, life, call, availability, repairShare, reasons };
}

export function upsertNote(notes: CapitalNote[], assetId: string, note: string, targetYear?: number) {
  const next = { assetId, note: note.trim(), ...(targetYear ? { targetYear } : {}) };
  const existing = notes.some((item) => item.assetId === assetId);
  return existing ? notes.map((item) => (item.assetId === assetId ? next : item)) : [...notes, next];
}
