import { addDaysISO, isOpenStatus, todayISO } from "@/lib/cmms/format";
import { isAssetLevel, migrateAssets, parentWouldCycle } from "@/lib/cmms/hierarchy";
import { readingOrderError } from "@/lib/cmms/meters";
import { defaultFailureCodes } from "@/lib/cmms/reports";
import { isLowStock, reorderBuyQty, statusAfterReceive, whole } from "@/lib/cmms/inventory";
import { seed } from "@/lib/cmms/seed";
import type {
  AssetStatus,
  CheckAnswer,
  CheckItem,
  CloseWoInput,
  DowntimeEvent,
  FailureCodeKind,
  MeterUnit,
  PmTrigger,
  CreateWoInput,
  AssetInput,
  Part,
  PartInput,
  PoLine,
  PoLineInput,
  Priority,
  PurchaseOrder,
  StockMove,
  WoPartLine,
  WoStatus,
  WorkOrder,
} from "@/lib/cmms/types";

export type LedgerData = ReturnType<typeof seed>;

export type LedgerSnapshot = LedgerData & { revision: number; customized: boolean };

export type Mutation<T> = { error: string | null; data: LedgerData; value: T };

function ok<T>(data: LedgerData, value: T): Mutation<T> {
  return { error: null, data, value };
}

function fail<T>(data: LedgerData, error: string): Mutation<T> {
  return { error, data, value: null as T };
}

function activeCode(data: LedgerData, id: string | undefined, kind: FailureCodeKind) {
  if (!id) return false;
  return data.failureCodes.some((code) => code.id === id && code.kind === kind && code.active);
}

function downStatus(priority: Priority): AssetStatus {
  return priority === "emergency" ? "down" : "degraded";
}

function stockSafe(data: LedgerData) {
  return data.parts.every((part) => Number.isInteger(part.onHand) && part.onHand >= 0);
}

function guarded<T>(data: LedgerData, value: T): Mutation<T> {
  if (!stockSafe(data)) return fail(data, "That would take the bin below zero.");
  return ok(data, value);
}

export function emptyLedger(): LedgerData {
  return {
    assets: [],
    workOrders: [],
    plans: [],
    technicians: [],
    parts: [],
    stockMoves: [],
    purchaseOrders: [],
    failureCodes: defaultFailureCodes(),
    meters: [],
    meterReadings: [],
    downtimeEvents: [],
    checklistTemplates: [],
    checklistRuns: [],
    capitalNotes: [],
    nextWo: 1,
    nextPo: 1,
    nextSlip: 1,
  };
}

/** Turn a zustand persist blob, or a raw ledger, into something the server can store. */
export function ledgerFromUnknown(raw: unknown): LedgerData | null {
  if (!raw || typeof raw !== "object") return null;
  const wrapped = raw as { state?: unknown };
  const state = wrapped.state && typeof wrapped.state === "object" ? wrapped.state : raw;
  const data = state as Partial<LedgerData>;
  if (
    !Array.isArray(data.assets) ||
    !Array.isArray(data.workOrders) ||
    !Array.isArray(data.plans) ||
    !Array.isArray(data.technicians)
  ) {
    return null;
  }
  const fresh = seed();
  return {
    assets: migrateAssets(data.assets),
    workOrders: data.workOrders,
    plans: data.plans,
    technicians: data.technicians,
    parts: Array.isArray(data.parts) ? data.parts : fresh.parts,
    stockMoves: Array.isArray(data.stockMoves) ? data.stockMoves : fresh.stockMoves,
    purchaseOrders: Array.isArray(data.purchaseOrders) ? data.purchaseOrders : fresh.purchaseOrders,
    failureCodes:
      Array.isArray(data.failureCodes) && data.failureCodes.length > 0
        ? data.failureCodes
        : fresh.failureCodes,
    meters: Array.isArray(data.meters) ? data.meters : [],
    meterReadings: Array.isArray(data.meterReadings) ? data.meterReadings : [],
    downtimeEvents: Array.isArray(data.downtimeEvents) ? data.downtimeEvents : [],
    checklistTemplates: Array.isArray(data.checklistTemplates) ? data.checklistTemplates : [],
    checklistRuns: Array.isArray(data.checklistRuns) ? data.checklistRuns : [],
    capitalNotes: Array.isArray(data.capitalNotes) ? data.capitalNotes : [],
    nextWo: typeof data.nextWo === "number" ? data.nextWo : fresh.nextWo,
    nextPo: typeof data.nextPo === "number" ? data.nextPo : fresh.nextPo,
    nextSlip: typeof data.nextSlip === "number" ? data.nextSlip : fresh.nextSlip,
  };
}

export function createWorkOrder(data: LedgerData, input: CreateWoInput): Mutation<string> {
  const n = data.nextWo;
  const id = `wo-${n}`;
  const wo: WorkOrder = {
    id,
    number: `WO-${n}`,
    assetId: input.assetId,
    planId: input.planId,
    type: input.type,
    status: "open",
    priority: input.priority,
    title: input.title.trim(),
    description: input.description.trim(),
    failureCode: input.type === "corrective" ? input.failureCode : undefined,
    reportedBy: input.reportedBy?.trim() || "Planner",
    assignee: input.assignee,
    openedAt: todayISO(),
    dueAt: input.dueAt,
    laborHours: 0,
    downtimeHours: 0,
    partsCost: 0,
    notes: "",
  };
  return ok(
    {
      ...data,
      nextWo: n + 1,
      workOrders: [wo, ...data.workOrders],
      assets:
        input.takeDown && input.type === "corrective"
          ? data.assets.map((asset) =>
              asset.id === input.assetId
                ? {
                    ...asset,
                    status: asset.status === "down" ? "down" : downStatus(input.priority),
                  }
                : asset,
            )
          : data.assets,
    },
    id,
  );
}

export function setWoStatus(data: LedgerData, id: string, status: WoStatus): Mutation<null> {
  return ok(
    {
      ...data,
      workOrders: data.workOrders.map((wo) => (wo.id === id ? { ...wo, status } : wo)),
    },
    null,
  );
}

export function completeWorkOrder(
  data: LedgerData,
  id: string,
  close: CloseWoInput,
): Mutation<null> {
  const wo = data.workOrders.find((item) => item.id === id);
  if (!wo) return fail(data, "Work order not found.");
  if (wo.type === "corrective") {
    if (
      !activeCode(data, close.problemCode, "problem") ||
      !activeCode(data, close.causeCode, "cause") ||
      !activeCode(data, close.remedyCode, "remedy")
    ) {
      return fail(data, "Break-fix close-out needs a problem, a cause, and a remedy.");
    }
  }
  const today = todayISO();
  return ok(
    {
      ...data,
      workOrders: data.workOrders.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "completed",
              completedAt: today,
              laborHours: close.laborHours,
              downtimeHours: close.downtimeHours,
              partsCost: close.partsCost,
              notes: close.notes.trim(),
              problemCode: close.problemCode || undefined,
              causeCode: close.causeCode || undefined,
              remedyCode: close.remedyCode || undefined,
            }
          : item,
      ),
      assets: data.assets.map((asset) => {
        if (asset.id !== wo.assetId || !close.returnToService) return asset;
        return { ...asset, status: "running" };
      }),
      plans: wo.planId
        ? data.plans.map((plan) => {
            if (plan.id !== wo.planId) return plan;
            const latest = [...(data.meterReadings ?? [])]
              .filter((reading) => reading.meterId === plan.meterId)
              .sort((a, b) => a.at.localeCompare(b.at))
              .at(-1);
            return {
              ...plan,
              lastDone: today,
              nextDue: addDaysISO(today, plan.intervalDays),
              lastMeter: latest ? latest.value : plan.lastMeter,
            };
          })
        : data.plans,
    },
    null,
  );
}

export function setAssetStatus(data: LedgerData, id: string, status: AssetStatus): Mutation<null> {
  return ok(
    {
      ...data,
      assets: data.assets.map((asset) => (asset.id === id ? { ...asset, status } : asset)),
    },
    null,
  );
}

export function setCondition(data: LedgerData, id: string, condition: number): Mutation<null> {
  return ok(
    {
      ...data,
      assets: data.assets.map((asset) =>
        asset.id === id
          ? { ...asset, condition: Math.max(0, Math.min(100, Math.round(condition))) }
          : asset,
      ),
    },
    null,
  );
}

export function logRuntime(data: LedgerData, id: string, hours: number): Mutation<null> {
  if (!Number.isFinite(hours) || hours <= 0) return ok(data, null);
  return ok(
    {
      ...data,
      assets: data.assets.map((asset) =>
        asset.id === id
          ? { ...asset, runtimeHours: Math.round((asset.runtimeHours + hours) * 10) / 10 }
          : asset,
      ),
    },
    null,
  );
}

export function releasePlan(data: LedgerData, planId: string): Mutation<string | null> {
  const plan = data.plans.find((item) => item.id === planId);
  if (!plan) return ok(data, null);
  const existing = data.workOrders.find(
    (wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled",
  );
  if (existing) return ok(data, existing.id);
  const tech = data.technicians.find((item) => item.trade === plan.trade) ?? data.technicians[0];
  const created = createWorkOrder(data, {
    assetId: plan.assetId,
    type: "preventive",
    priority: plan.nextDue < todayISO() ? "high" : "medium",
    title: plan.title,
    description: `Released from the ${plan.intervalDays}-day plan. Estimated ${plan.estimatedHours} h, ${plan.trade}.`,
    assignee: tech?.name ?? "Unassigned",
    dueAt: plan.nextDue < todayISO() ? todayISO() : plan.nextDue,
    planId: plan.id,
    reportedBy: "Planner",
    takeDown: false,
  });
  return ok(created.data, created.value);
}

export function restoreSample(): Mutation<null> {
  return ok(seed(), null);
}

export function savePart(data: LedgerData, input: PartInput): Mutation<null> {
  const number = input.number.trim();
  const description = input.description.trim();
  if (number.length < 2) return fail(data, "Give the part a number.");
  if (description.length < 2) return fail(data, "Describe the part.");
  const unitCost = whole(input.unitCost);
  const onHand = whole(input.onHand);
  const minQty = whole(input.minQty);
  const reorderQty = whole(input.reorderQty);
  if (unitCost == null || unitCost < 0) return fail(data, "Unit cost cannot be negative.");
  if (onHand == null || onHand < 0) return fail(data, "Quantity on hand cannot be negative.");
  if (minQty == null || minQty < 0) return fail(data, "Reorder point cannot be negative.");
  if (reorderQty == null || reorderQty < 1)
    return fail(data, "Reorder quantity must be at least 1.");
  const clash = data.parts.find(
    (part) => part.number.toLowerCase() === number.toLowerCase() && part.id !== input.id,
  );
  if (clash) return fail(data, "That part number is already in the crib.");
  const next: Omit<Part, "id"> = {
    number,
    description,
    manufacturer: input.manufacturer.trim(),
    vendor: input.vendor.trim() || "Unspecified",
    bin: input.bin.trim() || "Unassigned",
    unitCost,
    onHand,
    minQty,
    reorderQty,
    assetIds: input.assetIds,
  };
  if (input.id) {
    const existing = data.parts.find((part) => part.id === input.id);
    if (!existing) return fail(data, "That part is not in the crib.");
    const delta = onHand - existing.onHand;
    const slip = data.nextSlip;
    const move: StockMove = {
      id: `mv-${slip}`,
      partId: existing.id,
      at: todayISO(),
      qty: delta,
      reason: "adjust",
      note: "Count changed on the part record.",
    };
    return guarded(
      {
        ...data,
        parts: data.parts.map((part) => (part.id === input.id ? { ...next, id: part.id } : part)),
        nextSlip: delta === 0 ? data.nextSlip : slip + 1,
        stockMoves: delta === 0 ? data.stockMoves : [move, ...data.stockMoves],
      },
      null,
    );
  }
  const id = `p-${data.nextSlip}`;
  const slip = data.nextSlip;
  const move: StockMove | null =
    onHand === 0
      ? null
      : {
          id: `mv-${slip}`,
          partId: id,
          at: todayISO(),
          qty: onHand,
          reason: "adjust",
          note: "Opening balance.",
        };
  return guarded(
    {
      ...data,
      nextSlip: slip + (move ? 2 : 1),
      parts: [{ ...next, id }, ...data.parts],
      stockMoves: move ? [move, ...data.stockMoves] : data.stockMoves,
    },
    null,
  );
}

export function adjustStock(
  data: LedgerData,
  partId: string,
  delta: number,
  note: string,
): Mutation<null> {
  const qty = whole(delta);
  const reason = note.trim();
  if (qty == null || qty === 0) return fail(data, "Enter a quantity other than zero.");
  if (reason.length < 2) return fail(data, "Say why the count changed.");
  const part = data.parts.find((item) => item.id === partId);
  if (!part) return fail(data, "That part is not in the crib.");
  if (part.onHand + qty < 0) return fail(data, "That would take the bin below zero.");
  const slip = data.nextSlip;
  const move: StockMove = {
    id: `mv-${slip}`,
    partId,
    at: todayISO(),
    qty,
    reason: "adjust",
    note: reason,
  };
  return guarded(
    {
      ...data,
      nextSlip: slip + 1,
      parts: data.parts.map((item) =>
        item.id === partId ? { ...item, onHand: item.onHand + qty } : item,
      ),
      stockMoves: [move, ...data.stockMoves],
    },
    null,
  );
}

export function issuePart(
  data: LedgerData,
  woId: string,
  partId: string,
  qty: number,
): Mutation<null> {
  const count = whole(qty);
  if (count == null || count < 1) return fail(data, "Enter a quantity.");
  const wo = data.workOrders.find((item) => item.id === woId);
  const part = data.parts.find((item) => item.id === partId);
  if (!wo || !part) return fail(data, "That part is not on this order.");
  if (!isOpenStatus(wo.status)) return fail(data, "This order is closed.");
  if (count > part.onHand) return fail(data, `Only ${part.onHand} on the shelf.`);
  const slip = data.nextSlip;
  const used = wo.partsUsed ?? [];
  const match = used.find((line) => line.partId === partId && line.unitCost === part.unitCost);
  const partsUsed: WoPartLine[] = match
    ? used.map((line) => (line.id === match.id ? { ...line, qty: line.qty + count } : line))
    : [...used, { id: `use-${slip}`, partId, qty: count, unitCost: part.unitCost }];
  const move: StockMove = {
    id: `mv-${slip}`,
    partId,
    at: todayISO(),
    qty: -count,
    reason: "issue",
    note: wo.number,
    woId,
  };
  return guarded(
    {
      ...data,
      nextSlip: slip + 1,
      parts: data.parts.map((item) =>
        item.id === partId ? { ...item, onHand: item.onHand - count } : item,
      ),
      stockMoves: [move, ...data.stockMoves],
      workOrders: data.workOrders.map((item) =>
        item.id === woId
          ? { ...item, partsUsed, partsCost: item.partsCost + count * part.unitCost }
          : item,
      ),
    },
    null,
  );
}

export function returnPart(
  data: LedgerData,
  woId: string,
  lineId: string,
  qty: number,
): Mutation<null> {
  const count = whole(qty);
  if (count == null || count < 1) return fail(data, "Enter a quantity.");
  const wo = data.workOrders.find((item) => item.id === woId);
  const line = wo?.partsUsed?.find((item) => item.id === lineId);
  if (!wo || !line) return fail(data, "That issue is not on the order.");
  if (!isOpenStatus(wo.status)) return fail(data, "This order is closed.");
  if (count > line.qty) return fail(data, `Only ${line.qty} can come back.`);
  const slip = data.nextSlip;
  const partsUsed = (wo.partsUsed ?? [])
    .map((item) => (item.id === lineId ? { ...item, qty: item.qty - count } : item))
    .filter((item) => item.qty > 0);
  const move: StockMove = {
    id: `mv-${slip}`,
    partId: line.partId,
    at: todayISO(),
    qty: count,
    reason: "return",
    note: wo.number,
    woId,
  };
  return guarded(
    {
      ...data,
      nextSlip: slip + 1,
      parts: data.parts.map((item) =>
        item.id === line.partId ? { ...item, onHand: item.onHand + count } : item,
      ),
      stockMoves: [move, ...data.stockMoves],
      workOrders: data.workOrders.map((item) =>
        item.id === woId
          ? {
              ...item,
              partsUsed,
              partsCost: Math.max(0, item.partsCost - count * line.unitCost),
            }
          : item,
      ),
    },
    null,
  );
}

export function createPurchaseOrder(
  data: LedgerData,
  input: { vendor: string; notes: string; lines: PoLineInput[] },
): Mutation<string> {
  const vendor = input.vendor.trim();
  if (vendor.length < 2) return fail(data, "Name the vendor.");
  const lines: PoLine[] = [];
  let slip = data.nextSlip;
  for (const line of input.lines) {
    const qty = whole(line.qty);
    const unitCost = whole(line.unitCost);
    const part = data.parts.find((item) => item.id === line.partId);
    if (!part || qty == null || qty < 1 || unitCost == null || unitCost < 0) continue;
    lines.push({
      id: `pol-${slip}`,
      partId: part.id,
      qtyOrdered: qty,
      qtyReceived: 0,
      unitCost,
    });
    slip += 1;
  }
  const n = data.nextPo;
  const id = `po-${n}`;
  const po: PurchaseOrder = {
    id,
    number: `PO-${n}`,
    vendor,
    status: "draft",
    createdAt: todayISO(),
    notes: input.notes.trim(),
    lines,
  };
  return ok(
    {
      ...data,
      nextPo: n + 1,
      nextSlip: slip,
      purchaseOrders: [po, ...data.purchaseOrders],
    },
    id,
  );
}

export function addDraftLine(
  data: LedgerData,
  poId: string,
  partId: string,
  qty: number,
): Mutation<null> {
  const count = whole(qty);
  if (count == null || count < 1) return fail(data, "Enter a quantity.");
  const po = data.purchaseOrders.find((item) => item.id === poId);
  const part = data.parts.find((item) => item.id === partId);
  if (!po || !part) return fail(data, "That part is not on this order.");
  if (po.status !== "draft") return fail(data, "Only a draft can be changed.");
  const existing = po.lines.find((line) => line.partId === partId);
  const slip = data.nextSlip;
  const lines = existing
    ? po.lines.map((line) =>
        line.id === existing.id
          ? { ...line, qtyOrdered: line.qtyOrdered + count, unitCost: part.unitCost }
          : line,
      )
    : [
        ...po.lines,
        {
          id: `pol-${slip}`,
          partId,
          qtyOrdered: count,
          qtyReceived: 0,
          unitCost: part.unitCost,
        },
      ];
  return ok(
    {
      ...data,
      nextSlip: existing ? data.nextSlip : slip + 1,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, lines } : item,
      ),
    },
    null,
  );
}

export function removeDraftLine(data: LedgerData, poId: string, lineId: string): Mutation<null> {
  const po = data.purchaseOrders.find((item) => item.id === poId);
  if (!po || po.status !== "draft") return ok(data, null);
  return ok(
    {
      ...data,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId
          ? { ...item, lines: item.lines.filter((line) => line.id !== lineId) }
          : item,
      ),
    },
    null,
  );
}

export function issuePurchaseOrder(data: LedgerData, poId: string): Mutation<null> {
  const po = data.purchaseOrders.find((item) => item.id === poId);
  if (!po) return fail(data, "Purchase order not found.");
  if (po.status !== "draft") return fail(data, "Only a draft can be issued.");
  if (po.lines.length === 0) return fail(data, "Add a line before issuing.");
  return ok(
    {
      ...data,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, status: "issued", issuedAt: todayISO() } : item,
      ),
    },
    null,
  );
}

export function receivePurchaseOrder(
  data: LedgerData,
  poId: string,
  receipts: { lineId: string; qty: number }[],
): Mutation<null> {
  const po = data.purchaseOrders.find((item) => item.id === poId);
  if (!po) return fail(data, "Purchase order not found.");
  if (po.status !== "issued" && po.status !== "partial") {
    return fail(data, "Issue the order before receiving.");
  }
  const clean = receipts
    .map((row) => ({ lineId: row.lineId, qty: whole(row.qty) ?? 0 }))
    .filter((row) => row.qty > 0);
  if (clean.length === 0) return fail(data, "Enter a quantity to receive.");
  for (const row of clean) {
    const line = po.lines.find((item) => item.id === row.lineId);
    if (!line) return fail(data, "Unknown line.");
    if (row.qty > line.qtyOrdered - line.qtyReceived) {
      return fail(data, "That is more than is still open.");
    }
  }
  const slip = data.nextSlip;
  const lines = po.lines.map((line) => {
    const row = clean.find((item) => item.lineId === line.id);
    return row ? { ...line, qtyReceived: line.qtyReceived + row.qty } : line;
  });
  const moves: StockMove[] = clean.map((row, index) => {
    const line = po.lines.find((item) => item.id === row.lineId)!;
    return {
      id: `mv-${slip + index}`,
      partId: line.partId,
      at: todayISO(),
      qty: row.qty,
      reason: "receive",
      note: po.number,
      poId,
    };
  });
  return guarded(
    {
      ...data,
      nextSlip: slip + clean.length,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, lines, status: statusAfterReceive(lines) } : item,
      ),
      parts: data.parts.map((part) => {
        const got = clean
          .map((row) => ({ row, line: po.lines.find((item) => item.id === row.lineId) }))
          .filter((item) => item.line?.partId === part.id);
        if (got.length === 0) return part;
        const qty = got.reduce((sum, item) => sum + item.row.qty, 0);
        const last = got[got.length - 1]?.line;
        return {
          ...part,
          onHand: part.onHand + qty,
          unitCost: last ? last.unitCost : part.unitCost,
        };
      }),
      stockMoves: [...moves, ...data.stockMoves],
    },
    null,
  );
}

export function closePurchaseOrder(data: LedgerData, poId: string): Mutation<null> {
  const po = data.purchaseOrders.find((item) => item.id === poId);
  if (!po) return fail(data, "Purchase order not found.");
  if (po.status !== "received" && po.status !== "partial") {
    return fail(data, "This order cannot be closed.");
  }
  return ok(
    {
      ...data,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, status: "closed" } : item,
      ),
    },
    null,
  );
}

export function cancelPurchaseOrder(data: LedgerData, poId: string): Mutation<null> {
  const po = data.purchaseOrders.find((item) => item.id === poId);
  if (!po) return fail(data, "Purchase order not found.");
  const received = po.lines.some((line) => line.qtyReceived > 0);
  if (po.status !== "draft" && !(po.status === "issued" && !received)) {
    return fail(data, "Received goods have to stay on the order.");
  }
  return ok(
    {
      ...data,
      purchaseOrders: data.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, status: "cancelled" } : item,
      ),
    },
    null,
  );
}

export function draftLowStock(data: LedgerData): Mutation<string[]> {
  let current = data;
  const covered = new Set(
    current.purchaseOrders
      .filter((po) => po.status === "draft" || po.status === "issued" || po.status === "partial")
      .flatMap((po) => po.lines.map((line) => line.partId)),
  );
  const groups = new Map<string, Part[]>();
  for (const part of current.parts) {
    if (!isLowStock(part) || covered.has(part.id)) continue;
    const list = groups.get(part.vendor) ?? [];
    list.push(part);
    groups.set(part.vendor, list);
  }
  const ids: string[] = [];
  for (const [vendor, parts] of groups) {
    const created = createPurchaseOrder(current, {
      vendor,
      notes: "Drafted from parts at or below the reorder point.",
      lines: parts.map((part) => ({
        partId: part.id,
        qty: reorderBuyQty(part),
        unitCost: part.unitCost,
      })),
    });
    if (created.error || !created.value) return fail(current, created.error ?? "Could not draft.");
    current = created.data;
    ids.push(created.value);
  }
  return ok(current, ids);
}

const BRANCH_BLOCK = "Move the assets under this one before you retire or remove it.";

export function saveAsset(data: LedgerData, input: AssetInput): Mutation<string> {
  const tag = input.tag.trim();
  const name = input.name.trim();
  if (tag.length < 2) return fail(data, "Give the asset a tag.");
  if (name.length < 2) return fail(data, "Give the asset a name.");
  if (!isAssetLevel(input.level)) return fail(data, "Choose a level.");
  const parentId = input.parentId || null;
  if (parentId && !data.assets.some((asset) => asset.id === parentId)) {
    return fail(data, "That parent is not on the register.");
  }
  const id = input.id?.trim() || `asset-${tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  if (
    data.assets.some((asset) => asset.tag.toLowerCase() === tag.toLowerCase() && asset.id !== id)
  ) {
    return fail(data, "That tag is already in use.");
  }
  if (parentWouldCycle(data.assets, id, parentId)) {
    return fail(data, "That parent is inside this asset's own branch.");
  }
  const existing = data.assets.find((asset) => asset.id === id);
  const next = {
    id,
    tag,
    name,
    area: input.area,
    system: input.system.trim(),
    criticality: input.criticality,
    status: input.status,
    manufacturer: input.manufacturer.trim(),
    model: input.model.trim(),
    installed: input.installed || todayISO(),
    designLifeYears: input.designLifeYears,
    condition: input.condition,
    runtimeHours: input.runtimeHours,
    replacementCost: input.replacementCost,
    parentId,
    level: input.level,
    retired: existing?.retired === true,
  };
  return ok(
    {
      ...data,
      assets: existing
        ? data.assets.map((asset) => (asset.id === id ? next : asset))
        : [...data.assets, next],
    },
    id,
  );
}

export function moveAsset(data: LedgerData, id: string, parentId: string | null): Mutation<null> {
  const asset = data.assets.find((item) => item.id === id);
  if (!asset) return fail(data, "That asset is not on the register.");
  const parent = parentId || null;
  if (parent && !data.assets.some((item) => item.id === parent)) {
    return fail(data, "That parent is not on the register.");
  }
  if (parentWouldCycle(data.assets, id, parent)) {
    return fail(data, "That parent is inside this asset's own branch.");
  }
  return ok(
    {
      ...data,
      assets: data.assets.map((item) => (item.id === id ? { ...item, parentId: parent } : item)),
    },
    null,
  );
}

export function retireAsset(data: LedgerData, id: string): Mutation<null> {
  if (!data.assets.some((asset) => asset.id === id)) {
    return fail(data, "That asset is not on the register.");
  }
  if (data.assets.some((asset) => asset.parentId === id)) return fail(data, BRANCH_BLOCK);
  return ok(
    {
      ...data,
      assets: data.assets.map((asset) => (asset.id === id ? { ...asset, retired: true } : asset)),
    },
    null,
  );
}

export function deleteAsset(data: LedgerData, id: string): Mutation<null> {
  if (!data.assets.some((asset) => asset.id === id)) {
    return fail(data, "That asset is not on the register.");
  }
  if (data.assets.some((asset) => asset.parentId === id)) return fail(data, BRANCH_BLOCK);
  if (
    data.workOrders.some((wo) => wo.assetId === id) ||
    data.plans.some((plan) => plan.assetId === id)
  ) {
    return fail(data, "This asset has work or plans. Retire it instead of removing it.");
  }
  return ok(
    {
      ...data,
      assets: data.assets.filter((asset) => asset.id !== id),
      parts: data.parts.map((part) => ({
        ...part,
        assetIds: part.assetIds.filter((assetId) => assetId !== id),
      })),
    },
    null,
  );
}

export function saveFailureCode(
  data: LedgerData,
  input: { id?: string; kind: FailureCodeKind; code: string; label: string },
): Mutation<string> {
  const code = input.code.trim().toUpperCase();
  const label = input.label.trim();
  if (code.length < 2) return fail(data, "Give the code at least two letters.");
  if (label.length < 2) return fail(data, "Give the code a name.");
  const id = input.id?.trim() || `code-${input.kind}-${code.toLowerCase()}`;
  if (
    data.failureCodes.some(
      (item) => item.kind === input.kind && item.code === code && item.id !== id,
    )
  ) {
    return fail(data, "That code is already on this list.");
  }
  const existing = data.failureCodes.find((item) => item.id === id);
  const next = { id, kind: input.kind, code, label, active: existing?.active ?? true };
  return ok(
    {
      ...data,
      failureCodes: existing
        ? data.failureCodes.map((item) => (item.id === id ? next : item))
        : [...data.failureCodes, next],
    },
    id,
  );
}

export function setFailureCodeActive(
  data: LedgerData,
  id: string,
  active: boolean,
): Mutation<null> {
  if (!data.failureCodes.some((item) => item.id === id)) {
    return fail(data, "That code is not on the list.");
  }
  return ok(
    {
      ...data,
      failureCodes: data.failureCodes.map((item) => (item.id === id ? { ...item, active } : item)),
    },
    null,
  );
}

export function saveCapitalNote(
  data: LedgerData,
  input: { assetId: string; note: string; targetYear?: number },
): Mutation<null> {
  if (!data.assets.some((asset) => asset.id === input.assetId)) {
    return fail(data, "That asset is not on the register.");
  }
  const note = input.note.trim();
  const targetYear = input.targetYear && input.targetYear > 1990 ? input.targetYear : undefined;
  const next = { assetId: input.assetId, note, ...(targetYear ? { targetYear } : {}) };
  const exists = data.capitalNotes.some((item) => item.assetId === input.assetId);
  return ok(
    {
      ...data,
      capitalNotes: exists
        ? data.capitalNotes.map((item) => (item.assetId === input.assetId ? next : item))
        : [...data.capitalNotes, next],
    },
    null,
  );
}

export function assignWorkOrder(data: LedgerData, id: string, assignee: string): Mutation<null> {
  const name = assignee.trim();
  if (!name) return fail(data, "Choose a person.");
  if (!data.workOrders.some((wo) => wo.id === id)) return fail(data, "That work order is not in the ledger.");
  return ok(
    {
      ...data,
      workOrders: data.workOrders.map((wo) => (wo.id === id ? { ...wo, assignee: name } : wo)),
    },
    null,
  );
}

export function saveChecklistTemplate(
  data: LedgerData,
  input: { name: string; items: CheckItem[] },
): Mutation<string> {
  const name = input.name.trim();
  if (name.length < 2) return fail(data, "Name the checklist.");
  if (input.items.length === 0) return fail(data, "Add at least one item.");
  const id = `cl-${data.nextSlip}`;
  return ok(
    {
      ...data,
      nextSlip: data.nextSlip + 1,
      checklistTemplates: [
        ...data.checklistTemplates,
        {
          id,
          name,
          items: input.items.map((item, index) => ({ ...item, id: item.id || `${id}-${index}` })),
        },
      ],
    },
    id,
  );
}

export function attachChecklist(data: LedgerData, planId: string, templateId: string): Mutation<null> {
  if (!data.plans.some((plan) => plan.id === planId)) return fail(data, "That plan is not on the schedule.");
  if (!data.checklistTemplates.some((template) => template.id === templateId)) {
    return fail(data, "That checklist is not in the library.");
  }
  return ok(
    {
      ...data,
      plans: data.plans.map((plan) => (plan.id === planId ? { ...plan, checklistId: templateId } : plan)),
    },
    null,
  );
}

export function recordChecklist(
  data: LedgerData,
  input: { templateId: string; woId: string; by: string; answers: CheckAnswer[] },
): Mutation<string> {
  if (!data.checklistTemplates.some((template) => template.id === input.templateId)) {
    return fail(data, "That checklist is not in the library.");
  }
  if (!data.workOrders.some((wo) => wo.id === input.woId)) return fail(data, "That work order is not in the ledger.");
  const id = `clr-${data.nextSlip}`;
  return ok(
    {
      ...data,
      nextSlip: data.nextSlip + 1,
      checklistRuns: [
        {
          id,
          templateId: input.templateId,
          woId: input.woId,
          at: todayISO(),
          by: input.by,
          answers: input.answers,
        },
        ...data.checklistRuns,
      ],
    },
    id,
  );
}

export function logDowntime(
  data: LedgerData,
  input: {
    assetId: string;
    start: string;
    end?: string;
    planned: boolean;
    reason: string;
    woId?: string;
  },
): Mutation<string> {
  if (!data.assets.some((asset) => asset.id === input.assetId)) {
    return fail(data, "That asset is not on the register.");
  }
  const reason = input.reason.trim();
  if (reason.length < 2) return fail(data, "Give the downtime a reason.");
  if (!input.start) return fail(data, "Enter when it started.");
  if (input.end && Date.parse(input.end) <= Date.parse(input.start)) {
    return fail(data, "The end has to be after the start.");
  }
  if (input.woId && !data.workOrders.some((wo) => wo.id === input.woId)) {
    return fail(data, "That work order is not in the ledger.");
  }
  const id = `dt-${data.nextSlip}`;
  const event: DowntimeEvent = {
    id,
    assetId: input.assetId,
    start: input.start,
    planned: input.planned,
    reason,
    ...(input.end ? { end: input.end } : {}),
    ...(input.woId ? { woId: input.woId } : {}),
  };
  return ok(
    {
      ...data,
      nextSlip: data.nextSlip + 1,
      downtimeEvents: [...data.downtimeEvents, event],
    },
    id,
  );
}

export function saveMeter(
  data: LedgerData,
  input: { assetId: string; name: string; unit: MeterUnit },
): Mutation<string> {
  if (!data.assets.some((asset) => asset.id === input.assetId)) {
    return fail(data, "That asset is not on the register.");
  }
  const name = input.name.trim();
  if (name.length < 2) return fail(data, "Name the meter.");
  const id = `meter-${data.nextSlip}`;
  return ok(
    {
      ...data,
      nextSlip: data.nextSlip + 1,
      meters: [...data.meters, { id, assetId: input.assetId, name, unit: input.unit }],
    },
    id,
  );
}

export function recordReading(
  data: LedgerData,
  input: { meterId: string; value: number; at: string; by: string },
): Mutation<null> {
  const meter = data.meters.find((item) => item.id === input.meterId);
  if (!meter) return fail(data, "That meter is not on the asset.");
  const mine = data.meterReadings.filter((reading) => reading.meterId === meter.id);
  const error = readingOrderError(mine, input.value, input.at);
  if (error) return fail(data, error);
  return ok(
    {
      ...data,
      nextSlip: data.nextSlip + 1,
      meterReadings: [
        {
          id: `mr-${data.nextSlip}`,
          meterId: meter.id,
          value: input.value,
          at: input.at,
          by: input.by,
        },
        ...data.meterReadings,
      ],
    },
    null,
  );
}

export function setPlanTrigger(
  data: LedgerData,
  input: { planId: string; trigger: PmTrigger; meterId?: string; meterInterval?: number },
): Mutation<null> {
  const plan = data.plans.find((item) => item.id === input.planId);
  if (!plan) return fail(data, "That plan is not on the schedule.");
  if (input.trigger !== "calendar") {
    const meter = data.meters.find(
      (item) => item.id === input.meterId && item.assetId === plan.assetId,
    );
    if (!meter) return fail(data, "Choose a meter on this asset.");
    if (!input.meterInterval || input.meterInterval <= 0) {
      return fail(data, "Enter a meter interval.");
    }
  }
  return ok(
    {
      ...data,
      plans: data.plans.map((item) =>
        item.id === plan.id
          ? {
              ...item,
              trigger: input.trigger,
              meterId: input.trigger === "calendar" ? undefined : input.meterId,
              meterInterval: input.trigger === "calendar" ? undefined : input.meterInterval,
            }
          : item,
      ),
    },
    null,
  );
}
