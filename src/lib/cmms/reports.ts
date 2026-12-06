import { daysBetween } from "@/lib/cmms/format";
import { subtreeIds } from "@/lib/cmms/hierarchy";
import { woSpend } from "@/lib/cmms/metrics";
import type {
  Asset,
  FailureCode,
  FailureCodeKind,
  PurchaseOrder,
  WoType,
  WorkOrder,
} from "@/lib/cmms/types";

export const UNCODED = "Uncoded";

export function defaultFailureCodes(): FailureCode[] {
  const rows: Array<[FailureCodeKind, string, string, string]> = [
    ["problem", "p-brg", "BRG", "Bearing failure"],
    ["problem", "p-seal", "SEAL", "Seal leak"],
    ["problem", "p-elc", "ELC", "Electrical fault"],
    ["problem", "p-msc", "MSC", "Misalignment"],
    ["problem", "p-wer", "WER", "Wear"],
    ["problem", "p-ctl", "CTL", "Controls"],
    ["cause", "c-lub", "LUB", "Lubrication"],
    ["cause", "c-ope", "OPE", "Operator error"],
    ["cause", "c-wer", "WER", "Wear"],
    ["cause", "c-con", "CON", "Contamination"],
    ["cause", "c-ovr", "OVR", "Overload"],
    ["cause", "c-unk", "UNK", "Not determined"],
    ["remedy", "r-rep", "REP", "Replace"],
    ["remedy", "r-adj", "ADJ", "Adjust"],
    ["remedy", "r-rpr", "RPR", "Repair"],
    ["remedy", "r-cln", "CLN", "Clean"],
    ["remedy", "r-lub", "LUB", "Lubricate"],
  ];
  return rows.map(([kind, id, code, label]) => ({ id, kind, code, label, active: true }));
}

export type ReportFilters = {
  from: string;
  to: string;
  nodeId: string | null;
  type: "all" | WoType;
};

export function inDateRange(iso: string | undefined, from: string, to: string) {
  if (!iso) return false;
  const day = iso.slice(0, 10);
  return day >= from && day <= to;
}

export function closedInScope(workOrders: WorkOrder[], assets: Asset[], filters: ReportFilters) {
  const ids = filters.nodeId ? new Set(subtreeIds(assets, filters.nodeId, true)) : null;
  return workOrders.filter((wo) => {
    if (wo.status !== "completed") return false;
    if (!inDateRange(wo.completedAt ?? wo.openedAt, filters.from, filters.to)) return false;
    if (ids && !ids.has(wo.assetId)) return false;
    if (filters.type !== "all" && wo.type !== filters.type) return false;
    return true;
  });
}

export function codeLabel(codes: FailureCode[], id: string | undefined) {
  if (!id) return UNCODED;
  return codes.find((code) => code.id === id)?.label ?? UNCODED;
}

export type CountRow = { label: string; count: number };

export function countCodes(
  workOrders: WorkOrder[],
  codes: FailureCode[],
  pick: (wo: WorkOrder) => string | undefined,
): CountRow[] {
  const map = new Map<string, number>();
  for (const wo of workOrders) {
    const label = codeLabel(codes, pick(wo));
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Hours in the inclusive date range, minus recorded downtime, divided by failure count. */
export function mtbfHours(failures: WorkOrder[], from: string, to: string) {
  if (failures.length === 0) return null;
  const span = (daysBetween(from, to) + 1) * 24;
  const downtime = failures.reduce((sum, wo) => sum + wo.downtimeHours, 0);
  const operating = span - downtime;
  if (operating <= 0) return null;
  return operating / failures.length;
}

/** Average downtime hours on the closed break-fix orders. */
export function mttrHours(failures: WorkOrder[]) {
  if (failures.length === 0) return null;
  return failures.reduce((sum, wo) => sum + wo.downtimeHours, 0) / failures.length;
}

export type ActorRow = {
  assetId: string;
  tag: string;
  name: string;
  failures: number;
  mtbf: number | null;
  mttr: number | null;
};

export function badActors(
  workOrders: WorkOrder[],
  assets: Asset[],
  from: string,
  to: string,
): ActorRow[] {
  const groups = new Map<string, WorkOrder[]>();
  for (const wo of workOrders) {
    if (wo.type !== "corrective") continue;
    const list = groups.get(wo.assetId) ?? [];
    list.push(wo);
    groups.set(wo.assetId, list);
  }
  return [...groups.entries()]
    .map(([assetId, failures]) => {
      const asset = assets.find((item) => item.id === assetId);
      return {
        assetId,
        tag: asset?.tag ?? assetId,
        name: asset?.name ?? assetId,
        failures: failures.length,
        mtbf: mtbfHours(failures, from, to),
        mttr: mttrHours(failures),
      };
    })
    .sort((a, b) => b.failures - a.failures || a.tag.localeCompare(b.tag));
}

export type MoneyRow = { parts: number; labor: number; total: number };

function moneyOf(workOrders: WorkOrder[]): MoneyRow {
  const parts = workOrders.reduce((sum, wo) => sum + wo.partsCost, 0);
  const total = workOrders.reduce((sum, wo) => sum + woSpend(wo), 0);
  return { parts, labor: total - parts, total };
}

export type NodeCost = MoneyRow & {
  id: string;
  tag: string;
  name: string;
  hasChildren: boolean;
  direct: boolean;
};

export function costByChild(
  assets: Asset[],
  workOrders: WorkOrder[],
  nodeId: string | null,
): NodeCost[] {
  const nodes = nodeId
    ? assets.filter((asset) => asset.parentId === nodeId)
    : assets.filter(
        (asset) => !asset.parentId || !assets.some((item) => item.id === asset.parentId),
      );
  const rows: NodeCost[] = nodes.map((node) => {
    const ids = new Set(subtreeIds(assets, node.id, true));
    const money = moneyOf(workOrders.filter((wo) => ids.has(wo.assetId)));
    return {
      id: node.id,
      tag: node.tag,
      name: node.name,
      hasChildren: assets.some((asset) => asset.parentId === node.id),
      direct: false,
      ...money,
    };
  });
  if (nodeId) {
    const direct = moneyOf(workOrders.filter((wo) => wo.assetId === nodeId));
    if (direct.total > 0) {
      const node = assets.find((asset) => asset.id === nodeId);
      rows.unshift({
        id: nodeId,
        tag: node?.tag ?? "",
        name: "On this node",
        hasChildren: false,
        direct: true,
        ...direct,
      });
    }
  }
  return rows
    .filter((row) => row.total > 0)
    .sort((a, b) => Number(b.direct) - Number(a.direct) || b.total - a.total);
}

export function costByMonth(workOrders: WorkOrder[], from: string, to: string) {
  const map = new Map<string, WorkOrder[]>();
  for (const month of monthsBetween(from, to)) map.set(month, []);
  for (const wo of workOrders) {
    const month = (wo.completedAt ?? wo.openedAt).slice(0, 7);
    if (!map.has(month)) continue;
    map.get(month)?.push(wo);
  }
  return [...map.entries()].map(([month, rows]) => ({ month, ...moneyOf(rows) }));
}

export function costByType(workOrders: WorkOrder[]) {
  const types: WoType[] = ["corrective", "preventive", "inspection"];
  return types.map((type) => ({
    type,
    ...moneyOf(workOrders.filter((wo) => wo.type === type)),
  }));
}

export function vendorSpend(orders: PurchaseOrder[], from: string, to: string) {
  const map = new Map<string, number>();
  for (const po of orders) {
    const stamp = po.issuedAt ?? po.createdAt;
    if (!inDateRange(stamp, from, to)) continue;
    if (po.status === "draft" || po.status === "cancelled") continue;
    const received = po.lines.reduce((sum, line) => sum + line.qtyReceived * line.unitCost, 0);
    if (received <= 0) continue;
    map.set(po.vendor, (map.get(po.vendor) ?? 0) + received);
  }
  return [...map.entries()]
    .map(([vendor, total]) => ({ vendor, total }))
    .sort((a, b) => b.total - a.total || a.vendor.localeCompare(b.vendor));
}

export function pmRatio(workOrders: WorkOrder[]) {
  const planned = workOrders.filter(
    (wo) => wo.type === "preventive" || wo.type === "inspection",
  ).length;
  const reactive = workOrders.filter((wo) => wo.type === "corrective").length;
  const total = planned + reactive;
  if (total === 0) return { planned, reactive, ratio: null as number | null };
  return { planned, reactive, ratio: planned / total };
}

export function complianceTrend(workOrders: WorkOrder[], from: string, to: string) {
  return monthsBetween(from, to).map((month) => {
    const rows = workOrders.filter(
      (wo) => wo.type === "preventive" && (wo.completedAt ?? wo.openedAt).slice(0, 7) === month,
    );
    const onTime = rows.filter((wo) => (wo.completedAt ?? wo.openedAt) <= wo.dueAt).length;
    return {
      month,
      onTime,
      total: rows.length,
      compliance: rows.length === 0 ? null : onTime / rows.length,
    };
  });
}

export function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const endYear = Number(to.slice(0, 4));
  const endMonth = Number(to.slice(5, 7));
  if (!year || !month || !endYear || !endMonth) return out;
  while (year < endYear || (year === endYear && month <= endMonth)) {
    out.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

export function toCsv(headers: string[], rows: (string | number)[][]) {
  const escape = (value: string | number) => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [headers, ...rows].map((row) => row.map(escape).join(",")).join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
