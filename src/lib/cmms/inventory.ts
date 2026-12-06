import type { Part, PoLine, PoStatus, PurchaseOrder, WoPartLine } from "@/lib/cmms/types";

export function isLowStock(part: Part) {
  return part.onHand <= part.minQty;
}

export function stockTone(part: Part): "danger" | "warn" | "good" {
  if (part.onHand <= 0) return "danger";
  if (isLowStock(part)) return "warn";
  return "good";
}

export function stockLabel(part: Part) {
  if (part.onHand <= 0) return "Out";
  if (isLowStock(part)) return "Low";
  return "In stock";
}

export function issuedCost(lines: WoPartLine[] | undefined) {
  return (lines ?? []).reduce((sum, line) => sum + line.qty * line.unitCost, 0);
}

export function poExtended(line: PoLine) {
  return line.qtyOrdered * line.unitCost;
}

export function poTotal(lines: PoLine[]) {
  return lines.reduce((sum, line) => sum + poExtended(line), 0);
}

export function qtyStillOpen(line: PoLine) {
  return Math.max(0, line.qtyOrdered - line.qtyReceived);
}

/** Status implied by received quantities. Draft, closed, and cancelled are not derived here. */
export function statusAfterReceive(
  lines: PoLine[],
): Extract<PoStatus, "issued" | "partial" | "received"> {
  if (lines.length === 0 || lines.every((line) => line.qtyReceived <= 0)) return "issued";
  if (lines.every((line) => line.qtyReceived >= line.qtyOrdered)) return "received";
  return "partial";
}

export function isOpenPo(status: PoStatus) {
  return status === "draft" || status === "issued" || status === "partial";
}

export function qtyOnOrder(partId: string, orders: PurchaseOrder[]) {
  return orders
    .filter((po) => po.status === "draft" || po.status === "issued" || po.status === "partial")
    .flatMap((po) => po.lines)
    .filter((line) => line.partId === partId)
    .reduce((sum, line) => sum + qtyStillOpen(line), 0);
}

export function reorderBuyQty(part: Part) {
  return Math.max(part.reorderQty, part.minQty - part.onHand, 1);
}

export function lowPartsForVendor(
  parts: Part[],
  vendor: string,
  skipPartIds: Set<string> = new Set(),
) {
  const name = vendor.trim().toLowerCase();
  return parts.filter(
    (part) =>
      isLowStock(part) && !skipPartIds.has(part.id) && part.vendor.trim().toLowerCase() === name,
  );
}

export function whole(value: number) {
  if (!Number.isFinite(value)) return null;
  return Math.round(value);
}
