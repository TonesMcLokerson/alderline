import { subtreeIds } from "@/lib/cmms/hierarchy";
import type { Asset, DowntimeEvent, WorkOrder } from "@/lib/cmms/types";

export function ensureDowntime<T extends object>(data: T & { downtimeEvents?: unknown }) {
  return {
    ...data,
    downtimeEvents: Array.isArray(data.downtimeEvents) ? data.downtimeEvents : [],
  };
}

function ms(value: string) {
  return Date.parse(value);
}

/** Hours of downtime inside the window. Overlapping events on one asset count once. */
export function mergedDowntimeHours(
  events: Array<Pick<DowntimeEvent, "start" | "end">>,
  from: string,
  to: string,
) {
  const windowStart = ms(from);
  const windowEnd = ms(to);
  const slices = events
    .map((event) => {
      const start = Math.max(ms(event.start), windowStart);
      const end = Math.min(ms(event.end ?? to), windowEnd);
      return [start, end] as const;
    })
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cursor = -Infinity;
  for (const [start, end] of slices) {
    const fromMs = Math.max(start, cursor);
    if (end > fromMs) total += end - fromMs;
    cursor = Math.max(cursor, end);
  }
  return total / 3_600_000;
}

export function availabilityRatio(
  events: Array<Pick<DowntimeEvent, "start" | "end">>,
  from: string,
  to: string,
) {
  const windowHours = (ms(to) - ms(from)) / 3_600_000;
  if (!Number.isFinite(windowHours) || windowHours <= 0) return null;
  const down = mergedDowntimeHours(events, from, to);
  return Math.max(0, (windowHours - down) / windowHours);
}

export function nodeAvailability(
  assets: Asset[],
  events: DowntimeEvent[],
  nodeId: string,
  from: string,
  to: string,
) {
  const ids = new Set(subtreeIds(assets, nodeId, true));
  const leaves = assets.filter(
    (asset) =>
      ids.has(asset.id) && (asset.level === "machine" || asset.level === "component" || !asset.level),
  );
  const ratios = leaves
    .map((asset) =>
      availabilityRatio(
        events.filter((event) => event.assetId === asset.id),
        from,
        to,
      ),
    )
    .filter((value): value is number => value != null);
  if (ratios.length === 0) return null;
  return ratios.reduce((sum, value) => sum + value, 0) / ratios.length;
}

/**
 * Event hours always count. Work-order downtime hours count only when no event
 * points at that order, so a linked job is not added twice.
 */
export function reconciledDowntime(
  events: DowntimeEvent[],
  workOrders: WorkOrder[],
  from: string,
  to: string,
) {
  const linked = new Set(events.map((event) => event.woId).filter((id): id is string => Boolean(id)));
  const eventHours = mergedDowntimeHours(events, from, to);
  const woOnly = workOrders
    .filter((wo) => wo.status === "completed" && wo.downtimeHours > 0 && !linked.has(wo.id))
    .filter((wo) => {
      const stamp = wo.completedAt ?? wo.openedAt;
      return stamp >= from.slice(0, 10) && stamp <= to.slice(0, 10);
    })
    .reduce((sum, wo) => sum + wo.downtimeHours, 0);
  return { eventHours, woOnly, total: eventHours + woOnly };
}
