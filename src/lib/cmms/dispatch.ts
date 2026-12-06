import { isOpenStatus } from "@/lib/cmms/format";
import type { Technician, WorkOrder } from "@/lib/cmms/types";

const RANK = { emergency: 0, high: 1, medium: 2, low: 3 };

export function crewOnShift(technicians: Technician[], shift: string) {
  return technicians.filter((tech) => tech.shift === shift);
}

export function openFor(workOrders: WorkOrder[], name: string) {
  return workOrders.filter((wo) => isOpenStatus(wo.status) && wo.assignee === name);
}

export function backlog(workOrders: WorkOrder[], technicians: Technician[]) {
  const names = new Set(technicians.map((tech) => tech.name));
  return workOrders
    .filter((wo) => isOpenStatus(wo.status) && !names.has(wo.assignee))
    .sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.dueAt.localeCompare(b.dueAt));
}
