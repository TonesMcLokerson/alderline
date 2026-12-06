import { createServerFn } from "@tanstack/react-start";
import type { LedgerSnapshot } from "@/lib/cmms/mutate";
import type {
  AssetInput,
  AssetStatus,
  CheckAnswer,
  CheckItem,
  CloseWoInput,
  FailureCodeKind,
  MeterUnit,
  PmTrigger,
  CreateWoInput,
  PartInput,
  PoLineInput,
  WoStatus,
} from "@/lib/cmms/types";

/**
 * Client entry to the shared ledger. Handlers run only on the server.
 * Sign-in, when it is added, belongs in `assertLedgerAccess` — these functions
 * already call it.
 */

async function server() {
  return import("@/lib/cmms/ledger.server");
}

export const fetchLedger = createServerFn({ method: "POST" }).handler(
  async (): Promise<LedgerSnapshot> => {
    const { readLedger } = await server();
    return readLedger();
  },
);

export const fetchRevision = createServerFn({ method: "POST" }).handler(
  async (): Promise<number> => {
    const { readRevision } = await server();
    return readRevision();
  },
);

export const createWorkOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: CreateWoInput) => input)
  .handler(async ({ data }) => {
    const { writeWorkOrder } = await server();
    return writeWorkOrder(data);
  });

export const setWoStatusOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; status: WoStatus }) => input)
  .handler(async ({ data }) => {
    const { writeWoStatus } = await server();
    return writeWoStatus(data.id, data.status);
  });

export const completeWorkOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; close: CloseWoInput }) => input)
  .handler(async ({ data }) => {
    const { writeComplete } = await server();
    return writeComplete(data.id, data.close);
  });

export const saveAssetOnLedger = createServerFn({ method: "POST" })
  .validator((input: AssetInput) => input)
  .handler(async ({ data }) => {
    const { writeSaveAsset } = await server();
    return writeSaveAsset(data);
  });

export const moveAssetOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; parentId: string | null }) => input)
  .handler(async ({ data }) => {
    const { writeMoveAsset } = await server();
    return writeMoveAsset(data.id, data.parentId);
  });

export const retireAssetOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { writeRetireAsset } = await server();
    return writeRetireAsset(data.id);
  });

export const deleteAssetOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const { writeDeleteAsset } = await server();
    return writeDeleteAsset(data.id);
  });

export const saveCapitalNoteOnLedger = createServerFn({ method: "POST" })
  .validator((input: { assetId: string; note: string; targetYear?: number }) => input)
  .handler(async ({ data }) => {
    const { writeCapitalNote } = await server();
    return writeCapitalNote(data);
  });

export const assignWorkOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; assignee: string }) => input)
  .handler(async ({ data }) => {
    const { writeAssign } = await server();
    return writeAssign(data.id, data.assignee);
  });

export const saveChecklistOnLedger = createServerFn({ method: "POST" })
  .validator((input: { name: string; items: CheckItem[] }) => input)
  .handler(async ({ data }) => {
    const { writeChecklistTemplate } = await server();
    return writeChecklistTemplate(data);
  });

export const attachChecklistOnLedger = createServerFn({ method: "POST" })
  .validator((input: { planId: string; templateId: string }) => input)
  .handler(async ({ data }) => {
    const { writeAttachChecklist } = await server();
    return writeAttachChecklist(data.planId, data.templateId);
  });

export const recordChecklistOnLedger = createServerFn({ method: "POST" })
  .validator((input: { templateId: string; woId: string; answers: CheckAnswer[] }) => input)
  .handler(async ({ data }) => {
    const { writeChecklistRun } = await server();
    return writeChecklistRun(data);
  });

export const logDowntimeOnLedger = createServerFn({ method: "POST" })
  .validator(
    (input: {
      assetId: string;
      start: string;
      end?: string;
      planned: boolean;
      reason: string;
      woId?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { writeDowntime } = await server();
    return writeDowntime(data);
  });

export const saveMeterOnLedger = createServerFn({ method: "POST" })
  .validator((input: { assetId: string; name: string; unit: MeterUnit }) => input)
  .handler(async ({ data }) => {
    const { writeSaveMeter } = await server();
    return writeSaveMeter(data);
  });

export const recordReadingOnLedger = createServerFn({ method: "POST" })
  .validator((input: { meterId: string; value: number; at: string }) => input)
  .handler(async ({ data }) => {
    const { writeMeterReading } = await server();
    return writeMeterReading(data);
  });

export const setPlanTriggerOnLedger = createServerFn({ method: "POST" })
  .validator(
    (input: { planId: string; trigger: PmTrigger; meterId?: string; meterInterval?: number }) =>
      input,
  )
  .handler(async ({ data }) => {
    const { writePlanTrigger } = await server();
    return writePlanTrigger(data);
  });

export const saveFailureCodeOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id?: string; kind: FailureCodeKind; code: string; label: string }) => input)
  .handler(async ({ data }) => {
    const { writeSaveFailureCode } = await server();
    return writeSaveFailureCode(data);
  });

export const setFailureCodeActiveOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; active: boolean }) => input)
  .handler(async ({ data }) => {
    const { writeFailureCodeActive } = await server();
    return writeFailureCodeActive(data.id, data.active);
  });

export const setAssetStatusOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; status: AssetStatus }) => input)
  .handler(async ({ data }) => {
    const { writeAssetStatus } = await server();
    return writeAssetStatus(data.id, data.status);
  });

export const setConditionOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; condition: number }) => input)
  .handler(async ({ data }) => {
    const { writeCondition } = await server();
    return writeCondition(data.id, data.condition);
  });

export const logRuntimeOnLedger = createServerFn({ method: "POST" })
  .validator((input: { id: string; hours: number }) => input)
  .handler(async ({ data }) => {
    const { writeRuntime } = await server();
    return writeRuntime(data.id, data.hours);
  });

export const releasePlanOnLedger = createServerFn({ method: "POST" })
  .validator((input: { planId: string }) => input)
  .handler(async ({ data }) => {
    const { writeRelease } = await server();
    return writeRelease(data.planId);
  });

export const restoreLedger = createServerFn({ method: "POST" }).handler(async () => {
  const { writeRestore } = await server();
  return writeRestore();
});

export const savePartOnLedger = createServerFn({ method: "POST" })
  .validator((input: PartInput) => input)
  .handler(async ({ data }) => {
    const { writePart } = await server();
    return writePart(data);
  });

export const adjustStockOnLedger = createServerFn({ method: "POST" })
  .validator((input: { partId: string; delta: number; note: string }) => input)
  .handler(async ({ data }) => {
    const { writeAdjust } = await server();
    return writeAdjust(data.partId, data.delta, data.note);
  });

export const issuePartOnLedger = createServerFn({ method: "POST" })
  .validator((input: { woId: string; partId: string; qty: number }) => input)
  .handler(async ({ data }) => {
    const { writeIssue } = await server();
    return writeIssue(data.woId, data.partId, data.qty);
  });

export const returnPartOnLedger = createServerFn({ method: "POST" })
  .validator((input: { woId: string; lineId: string; qty: number }) => input)
  .handler(async ({ data }) => {
    const { writeReturn } = await server();
    return writeReturn(data.woId, data.lineId, data.qty);
  });

export const createPurchaseOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { vendor: string; notes: string; lines: PoLineInput[] }) => input)
  .handler(async ({ data }) => {
    const { writePurchaseOrder } = await server();
    return writePurchaseOrder(data);
  });

export const addDraftLineOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string; partId: string; qty: number }) => input)
  .handler(async ({ data }) => {
    const { writeAddDraftLine } = await server();
    return writeAddDraftLine(data.poId, data.partId, data.qty);
  });

export const removeDraftLineOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string; lineId: string }) => input)
  .handler(async ({ data }) => {
    const { writeRemoveDraftLine } = await server();
    return writeRemoveDraftLine(data.poId, data.lineId);
  });

export const issuePurchaseOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string }) => input)
  .handler(async ({ data }) => {
    const { writeIssuePurchaseOrder } = await server();
    return writeIssuePurchaseOrder(data.poId);
  });

export const receivePurchaseOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string; receipts: { lineId: string; qty: number }[] }) => input)
  .handler(async ({ data }) => {
    const { writeReceive } = await server();
    return writeReceive(data.poId, data.receipts);
  });

export const closePurchaseOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string }) => input)
  .handler(async ({ data }) => {
    const { writeClosePurchaseOrder } = await server();
    return writeClosePurchaseOrder(data.poId);
  });

export const cancelPurchaseOrderOnLedger = createServerFn({ method: "POST" })
  .validator((input: { poId: string }) => input)
  .handler(async ({ data }) => {
    const { writeCancelPurchaseOrder } = await server();
    return writeCancelPurchaseOrder(data.poId);
  });

export const draftLowStockOnLedger = createServerFn({ method: "POST" }).handler(async () => {
  const { writeDraftLowStock } = await server();
  return writeDraftLowStock();
});

export const importLedgerOnServer = createServerFn({ method: "POST" })
  .validator((input: { raw: unknown; force: boolean }) => input)
  .handler(async ({ data }) => {
    const { importBrowserLedger } = await server();
    return importBrowserLedger(data.raw, data.force);
  });

export type { LedgerSnapshot } from "@/lib/cmms/mutate";
