import { addDaysISO, daysBetween } from "@/lib/cmms/format";
import type { MeterReading, PmPlan } from "@/lib/cmms/types";

export function ensureMeters<T extends object>(
  data: T & { meters?: unknown; meterReadings?: unknown },
) {
  return {
    ...data,
    meters: Array.isArray(data.meters) ? data.meters : [],
    meterReadings: Array.isArray(data.meterReadings) ? data.meterReadings : [],
  };
}

export function readingOrderError(existing: MeterReading[], value: number, at: string) {
  if (!Number.isFinite(value) || value < 0) return "Enter a meter reading of zero or more.";
  if (!at) return "Enter the date of the reading.";
  const sorted = [...existing].sort((a, b) => a.at.localeCompare(b.at) || a.value - b.value);
  const before = [...sorted].reverse().find((reading) => reading.at <= at);
  const after = sorted.find((reading) => reading.at > at);
  if (before && value < before.value) return "That reading goes backwards.";
  if (after && value > after.value) return "That reading is higher than a later one.";
  return null;
}

export type MeterForecast = {
  nextValue: number | null;
  perDay: number | null;
  date: string | null;
};

/** Next trigger value, and the date it is reached at the average daily gain. */
export function forecastMeter(
  readings: MeterReading[],
  interval: number,
  lastMeter: number | undefined,
  today: string,
): MeterForecast {
  if (!Number.isFinite(interval) || interval <= 0)
    return { nextValue: null, perDay: null, date: null };
  const sorted = [...readings].sort((a, b) => a.at.localeCompare(b.at) || a.value - b.value);
  if (sorted.length === 0) return { nextValue: null, perDay: null, date: null };
  const latest = sorted[sorted.length - 1];
  const nextValue = (lastMeter ?? latest.value) + interval;
  let perDay: number | null = null;
  if (sorted.length >= 2) {
    const first = sorted[0];
    const days = Math.max(1, daysBetween(first.at, latest.at));
    const gain = latest.value - first.value;
    if (gain > 0) perDay = gain / days;
  }
  if (perDay == null) return { nextValue, perDay: null, date: null };
  const daysLeft = (nextValue - latest.value) / perDay;
  return { nextValue, perDay, date: addDaysISO(today, Math.ceil(daysLeft)) };
}

/** Calendar date, meter forecast, or the earlier of the two. */
export function planDueDate(plan: PmPlan, forecastDate: string | null) {
  const trigger = plan.trigger ?? "calendar";
  if (trigger === "meter") return forecastDate ?? plan.nextDue;
  if (trigger === "first" && forecastDate)
    return forecastDate < plan.nextDue ? forecastDate : plan.nextDue;
  return plan.nextDue;
}
