import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addDaysISO, isOpenStatus, todayISO } from "@/lib/cmms/format";
import { isLowStock, reorderBuyQty, statusAfterReceive, whole } from "@/lib/cmms/inventory";
import { seed } from "@/lib/cmms/seed";
import type {
  AssetStatus,
  CloseWoInput,
  Composer,
  CreateWoInput,
  Part,
  PartInput,
  PmPlan,
  PoLine,
  PoLineInput,
  Priority,
  PurchaseOrder,
  StockMove,
  Technician,
  WoPartLine,
  WoStatus,
  WorkOrder,
  Asset,
} from "@/lib/cmms/types";

type Data = {
  assets: Asset[];
  workOrders: WorkOrder[];
  plans: PmPlan[];
  technicians: Technician[];
  parts: Part[];
  stockMoves: StockMove[];
  purchaseOrders: PurchaseOrder[];
  nextWo: number;
  nextPo: number;
  nextSlip: number;
};

type CmmsState = Data & {
  composer: Composer | null;
  completingId: string | null;
  openComposer: (composer?: Composer) => void;
  closeComposer: () => void;
  startComplete: (id: string) => void;
  closeComplete: () => void;
  createWorkOrder: (input: CreateWoInput) => string;
  setWoStatus: (id: string, status: WoStatus) => void;
  completeWorkOrder: (id: string, close: CloseWoInput) => void;
  setAssetStatus: (id: string, status: AssetStatus) => void;
  setCondition: (id: string, condition: number) => void;
  logRuntime: (id: string, hours: number) => void;
  releasePlan: (planId: string) => string | null;
  restoreSample: () => void;
  savePart: (input: PartInput) => string | null;
  adjustStock: (partId: string, delta: number, note: string) => string | null;
  issuePart: (woId: string, partId: string, qty: number) => string | null;
  returnPart: (woId: string, lineId: string, qty: number) => string | null;
  createPurchaseOrder: (input: {
    vendor: string;
    notes: string;
    lines: PoLineInput[];
  }) => { id: string } | { error: string };
  addDraftLine: (poId: string, partId: string, qty: number) => string | null;
  removeDraftLine: (poId: string, lineId: string) => void;
  issuePurchaseOrder: (poId: string) => string | null;
  receivePurchaseOrder: (
    poId: string,
    receipts: { lineId: string; qty: number }[],
  ) => string | null;
  closePurchaseOrder: (poId: string) => string | null;
  cancelPurchaseOrder: (poId: string) => string | null;
  draftLowStock: () => string[];
};

function downStatus(priority: Priority): AssetStatus {
  return priority === "emergency" ? "down" : "degraded";
}

const sample = seed();

export const useCmms = create<CmmsState>()(
  persist(
    (set, get) => ({
      ...sample,
      composer: null,
      completingId: null,
      openComposer: (composer) => set({ composer: composer ?? {} }),
      closeComposer: () => set({ composer: null }),
      startComplete: (id) => set({ completingId: id }),
      closeComplete: () => set({ completingId: null }),
      createWorkOrder: (input) => {
        const n = get().nextWo;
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
        set((s) => ({
          nextWo: n + 1,
          workOrders: [wo, ...s.workOrders],
          composer: null,
          assets:
            input.takeDown && input.type === "corrective"
              ? s.assets.map((a) =>
                  a.id === input.assetId
                    ? { ...a, status: a.status === "down" ? "down" : downStatus(input.priority) }
                    : a,
                )
              : s.assets,
        }));
        return id;
      },
      setWoStatus: (id, status) =>
        set((s) => ({
          workOrders: s.workOrders.map((wo) => (wo.id === id ? { ...wo, status } : wo)),
        })),
      completeWorkOrder: (id, close) => {
        const wo = get().workOrders.find((w) => w.id === id);
        if (!wo) return;
        const today = todayISO();
        set((s) => ({
          completingId: null,
          workOrders: s.workOrders.map((w) =>
            w.id === id
              ? {
                  ...w,
                  status: "completed",
                  completedAt: today,
                  laborHours: close.laborHours,
                  downtimeHours: close.downtimeHours,
                  partsCost: close.partsCost,
                  notes: close.notes.trim(),
                }
              : w,
          ),
          assets: s.assets.map((a) => {
            if (a.id !== wo.assetId || !close.returnToService) return a;
            return { ...a, status: "running" };
          }),
          plans: wo.planId
            ? s.plans.map((p) =>
                p.id === wo.planId
                  ? { ...p, lastDone: today, nextDue: addDaysISO(today, p.intervalDays) }
                  : p,
              )
            : s.plans,
        }));
      },
      setAssetStatus: (id, status) =>
        set((s) => ({
          assets: s.assets.map((a) => (a.id === id ? { ...a, status } : a)),
        })),
      setCondition: (id, condition) =>
        set((s) => ({
          assets: s.assets.map((a) =>
            a.id === id
              ? { ...a, condition: Math.max(0, Math.min(100, Math.round(condition))) }
              : a,
          ),
        })),
      logRuntime: (id, hours) => {
        if (!Number.isFinite(hours) || hours <= 0) return;
        set((s) => ({
          assets: s.assets.map((a) =>
            a.id === id
              ? { ...a, runtimeHours: Math.round((a.runtimeHours + hours) * 10) / 10 }
              : a,
          ),
        }));
      },
      releasePlan: (planId) => {
        const state = get();
        const plan = state.plans.find((p) => p.id === planId);
        if (!plan) return null;
        const existing = state.workOrders.find(
          (wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled",
        );
        if (existing) return existing.id;
        const tech = state.technicians.find((t) => t.trade === plan.trade) ?? state.technicians[0];
        return state.createWorkOrder({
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
      },
      restoreSample: () => {
        const fresh = seed();
        set({
          ...fresh,
          composer: null,
          completingId: null,
        });
      },
      savePart: (input) => {
        const number = input.number.trim();
        const description = input.description.trim();
        if (number.length < 2) return "Give the part a number.";
        if (description.length < 2) return "Describe the part.";
        const unitCost = whole(input.unitCost);
        const onHand = whole(input.onHand);
        const minQty = whole(input.minQty);
        const reorderQty = whole(input.reorderQty);
        if (unitCost == null || unitCost < 0) return "Unit cost cannot be negative.";
        if (onHand == null || onHand < 0) return "Quantity on hand cannot be negative.";
        if (minQty == null || minQty < 0) return "Reorder point cannot be negative.";
        if (reorderQty == null || reorderQty < 1) return "Reorder quantity must be at least 1.";
        const clash = get().parts.find(
          (part) => part.number.toLowerCase() === number.toLowerCase() && part.id !== input.id,
        );
        if (clash) return "That part number is already in the crib.";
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
        const state = get();
        if (input.id) {
          const existing = state.parts.find((part) => part.id === input.id);
          if (!existing) return "That part is not in the crib.";
          const delta = onHand - existing.onHand;
          const slip = state.nextSlip;
          set((s) => ({
            parts: s.parts.map((part) => (part.id === input.id ? { ...next, id: part.id } : part)),
            nextSlip: delta === 0 ? s.nextSlip : slip + 1,
            stockMoves:
              delta === 0
                ? s.stockMoves
                : [
                    {
                      id: `mv-${slip}`,
                      partId: existing.id,
                      at: todayISO(),
                      qty: delta,
                      reason: "adjust",
                      note: "Count changed on the part record.",
                    },
                    ...s.stockMoves,
                  ],
          }));
          return null;
        }
        const id = `p-${state.nextSlip}`;
        const slip = state.nextSlip;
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
        set((s) => ({
          nextSlip: slip + (move ? 2 : 1),
          parts: [{ ...next, id }, ...s.parts],
          stockMoves: move ? [move, ...s.stockMoves] : s.stockMoves,
        }));
        return null;
      },
      adjustStock: (partId, delta, note) => {
        const qty = whole(delta);
        const reason = note.trim();
        if (qty == null || qty === 0) return "Enter a quantity other than zero.";
        if (reason.length < 2) return "Say why the count changed.";
        const part = get().parts.find((item) => item.id === partId);
        if (!part) return "That part is not in the crib.";
        if (part.onHand + qty < 0) return "That would take the bin below zero.";
        const slip = get().nextSlip;
        const move: StockMove = {
          id: `mv-${slip}`,
          partId,
          at: todayISO(),
          qty,
          reason: "adjust",
          note: reason,
        };
        set((s) => ({
          nextSlip: slip + 1,
          parts: s.parts.map((item) =>
            item.id === partId ? { ...item, onHand: item.onHand + qty } : item,
          ),
          stockMoves: [move, ...s.stockMoves],
        }));
        return null;
      },
      issuePart: (woId, partId, qty) => {
        const count = whole(qty);
        if (count == null || count < 1) return "Enter a quantity.";
        const state = get();
        const wo = state.workOrders.find((item) => item.id === woId);
        const part = state.parts.find((item) => item.id === partId);
        if (!wo || !part) return "That part is not on this order.";
        if (!isOpenStatus(wo.status)) return "This order is closed.";
        if (count > part.onHand) return `Only ${part.onHand} on the shelf.`;
        const slip = state.nextSlip;
        const used = wo.partsUsed ?? [];
        const match = used.find(
          (line) => line.partId === partId && line.unitCost === part.unitCost,
        );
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
        set((s) => ({
          nextSlip: slip + 1,
          parts: s.parts.map((item) =>
            item.id === partId ? { ...item, onHand: item.onHand - count } : item,
          ),
          stockMoves: [move, ...s.stockMoves],
          workOrders: s.workOrders.map((item) =>
            item.id === woId
              ? { ...item, partsUsed, partsCost: item.partsCost + count * part.unitCost }
              : item,
          ),
        }));
        return null;
      },
      returnPart: (woId, lineId, qty) => {
        const count = whole(qty);
        if (count == null || count < 1) return "Enter a quantity.";
        const state = get();
        const wo = state.workOrders.find((item) => item.id === woId);
        const line = wo?.partsUsed?.find((item) => item.id === lineId);
        if (!wo || !line) return "That issue is not on the order.";
        if (!isOpenStatus(wo.status)) return "This order is closed.";
        if (count > line.qty) return `Only ${line.qty} can come back.`;
        const slip = state.nextSlip;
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
        set((s) => ({
          nextSlip: slip + 1,
          parts: s.parts.map((item) =>
            item.id === line.partId ? { ...item, onHand: item.onHand + count } : item,
          ),
          stockMoves: [move, ...s.stockMoves],
          workOrders: s.workOrders.map((item) =>
            item.id === woId
              ? {
                  ...item,
                  partsUsed,
                  partsCost: Math.max(0, item.partsCost - count * line.unitCost),
                }
              : item,
          ),
        }));
        return null;
      },
      createPurchaseOrder: (input) => {
        const vendor = input.vendor.trim();
        if (vendor.length < 2) return { error: "Name the vendor." };
        const lines: PoLine[] = [];
        const state = get();
        let slip = state.nextSlip;
        for (const line of input.lines) {
          const qty = whole(line.qty);
          const unitCost = whole(line.unitCost);
          const part = state.parts.find((item) => item.id === line.partId);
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
        const n = state.nextPo;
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
        set({
          nextPo: n + 1,
          nextSlip: slip,
          purchaseOrders: [po, ...state.purchaseOrders],
        });
        return { id };
      },
      addDraftLine: (poId, partId, qty) => {
        const count = whole(qty);
        if (count == null || count < 1) return "Enter a quantity.";
        const state = get();
        const po = state.purchaseOrders.find((item) => item.id === poId);
        const part = state.parts.find((item) => item.id === partId);
        if (!po || !part) return "That part is not on this order.";
        if (po.status !== "draft") return "Only a draft can be changed.";
        const existing = po.lines.find((line) => line.partId === partId);
        const slip = state.nextSlip;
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
        set((s) => ({
          nextSlip: existing ? s.nextSlip : slip + 1,
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId ? { ...item, lines } : item,
          ),
        }));
        return null;
      },
      removeDraftLine: (poId, lineId) => {
        const po = get().purchaseOrders.find((item) => item.id === poId);
        if (!po || po.status !== "draft") return;
        set((s) => ({
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId
              ? { ...item, lines: item.lines.filter((line) => line.id !== lineId) }
              : item,
          ),
        }));
      },
      issuePurchaseOrder: (poId) => {
        const po = get().purchaseOrders.find((item) => item.id === poId);
        if (!po) return "Purchase order not found.";
        if (po.status !== "draft") return "Only a draft can be issued.";
        if (po.lines.length === 0) return "Add a line before issuing.";
        set((s) => ({
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId ? { ...item, status: "issued", issuedAt: todayISO() } : item,
          ),
        }));
        return null;
      },
      receivePurchaseOrder: (poId, receipts) => {
        const po = get().purchaseOrders.find((item) => item.id === poId);
        if (!po) return "Purchase order not found.";
        if (po.status !== "issued" && po.status !== "partial")
          return "Issue the order before receiving.";
        const clean = receipts
          .map((row) => ({ lineId: row.lineId, qty: whole(row.qty) ?? 0 }))
          .filter((row) => row.qty > 0);
        if (clean.length === 0) return "Enter a quantity to receive.";
        for (const row of clean) {
          const line = po.lines.find((item) => item.id === row.lineId);
          if (!line) return "Unknown line.";
          if (row.qty > line.qtyOrdered - line.qtyReceived)
            return "That is more than is still open.";
        }
        const slip = get().nextSlip;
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
        set((s) => ({
          nextSlip: slip + clean.length,
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId ? { ...item, lines, status: statusAfterReceive(lines) } : item,
          ),
          parts: s.parts.map((part) => {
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
          stockMoves: [...moves, ...s.stockMoves],
        }));
        return null;
      },
      closePurchaseOrder: (poId) => {
        const po = get().purchaseOrders.find((item) => item.id === poId);
        if (!po) return "Purchase order not found.";
        if (po.status !== "received" && po.status !== "partial" && po.status !== "issued") {
          return "This order cannot be closed.";
        }
        set((s) => ({
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId ? { ...item, status: "closed" } : item,
          ),
        }));
        return null;
      },
      cancelPurchaseOrder: (poId) => {
        const po = get().purchaseOrders.find((item) => item.id === poId);
        if (!po) return "Purchase order not found.";
        const received = po.lines.some((line) => line.qtyReceived > 0);
        if (po.status !== "draft" && !(po.status === "issued" && !received)) {
          return "Received goods have to stay on the order.";
        }
        set((s) => ({
          purchaseOrders: s.purchaseOrders.map((item) =>
            item.id === poId ? { ...item, status: "cancelled" } : item,
          ),
        }));
        return null;
      },
      draftLowStock: () => {
        const state = get();
        const covered = new Set(
          state.purchaseOrders
            .filter(
              (po) => po.status === "draft" || po.status === "issued" || po.status === "partial",
            )
            .flatMap((po) => po.lines.map((line) => line.partId)),
        );
        const groups = new Map<string, Part[]>();
        for (const part of state.parts) {
          if (!isLowStock(part) || covered.has(part.id)) continue;
          const list = groups.get(part.vendor) ?? [];
          list.push(part);
          groups.set(part.vendor, list);
        }
        const ids: string[] = [];
        for (const [vendor, parts] of groups) {
          const created = get().createPurchaseOrder({
            vendor,
            notes: "Drafted from parts at or below the reorder point.",
            lines: parts.map((part) => ({
              partId: part.id,
              qty: reorderBuyQty(part),
              unitCost: part.unitCost,
            })),
          });
          if ("id" in created) ids.push(created.id);
        }
        return ids;
      },
    }),
    {
      name: "alderline-cmms-v1",
      skipHydration: true,
      partialize: (s) => ({
        assets: s.assets,
        workOrders: s.workOrders,
        plans: s.plans,
        technicians: s.technicians,
        parts: s.parts,
        stockMoves: s.stockMoves,
        purchaseOrders: s.purchaseOrders,
        nextWo: s.nextWo,
        nextPo: s.nextPo,
        nextSlip: s.nextSlip,
      }),
      merge: (persisted, current) => {
        const data = persisted as Partial<Data> | undefined;
        if (!data?.assets || !data.workOrders || !data.plans || !data.technicians) return current;
        const fresh = seed();
        return {
          ...current,
          assets: data.assets,
          workOrders: data.workOrders,
          plans: data.plans,
          technicians: data.technicians,
          parts: data.parts ?? fresh.parts,
          stockMoves: data.stockMoves ?? fresh.stockMoves,
          purchaseOrders: data.purchaseOrders ?? fresh.purchaseOrders,
          nextWo: data.nextWo ?? current.nextWo,
          nextPo: data.nextPo ?? fresh.nextPo,
          nextSlip: data.nextSlip ?? fresh.nextSlip,
          composer: null,
          completingId: null,
        };
      },
    },
  ),
);

export function openPlanWork(planId: string, workOrders: WorkOrder[]) {
  return workOrders.find(
    (wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled",
  );
}
