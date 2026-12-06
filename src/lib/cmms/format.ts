import type { AssetStatus, Priority, WoStatus, WoType } from "@/lib/cmms/types";

export function todayISO(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number) {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string) {
  const a = Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10));
  const b = Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function prettyDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function dueLabel(iso: string, today = todayISO()) {
  const n = daysBetween(today, iso);
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  if (n > 1) return `Due in ${n} days`;
  if (n === -1) return "1 day overdue";
  return `${Math.abs(n)} days overdue`;
}

export function money(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export function hoursLabel(n: number) {
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n)} h`;
}

export function num(n: number, digits = 0) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
}

const STATUS: Record<AssetStatus, string> = {
  running: "Running",
  degraded: "Degraded",
  down: "Down",
  standby: "Standby",
};

const WO: Record<WoStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_parts: "Waiting on parts",
  completed: "Completed",
  cancelled: "Cancelled",
};

const PRIORITY: Record<Priority, string> = {
  emergency: "Emergency",
  high: "High",
  medium: "Medium",
  low: "Low",
};

const TYPE: Record<WoType, string> = {
  corrective: "Break-fix",
  preventive: "Preventive",
  inspection: "Inspection",
};

export function statusLabel(s: AssetStatus) {
  return STATUS[s];
}
export function woStatusLabel(s: WoStatus) {
  return WO[s];
}
export function priorityLabel(s: Priority) {
  return PRIORITY[s];
}
export function typeLabel(s: WoType) {
  return TYPE[s];
}

export function isOpenStatus(s: WoStatus) {
  return s !== "completed" && s !== "cancelled";
}
