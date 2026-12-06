import { withTransaction, type Sql } from "@/lib/db";
import { todayISO } from "@/lib/cmms/format";
import { migrateAssets } from "@/lib/cmms/hierarchy";
import { defaultFailureCodes } from "@/lib/cmms/reports";
import { assertLedgerAccess, type SessionUser } from "@/lib/cmms/ledger-access.server";
import { can, canTouchAssignee, type LedgerAction } from "@/lib/cmms/permissions";
import {
  addDraftLine,
  adjustStock,
  cancelPurchaseOrder,
  closePurchaseOrder,
  completeWorkOrder,
  createPurchaseOrder,
  createWorkOrder,
  draftLowStock,
  issuePart,
  issuePurchaseOrder,
  ledgerFromUnknown,
  logRuntime,
  receivePurchaseOrder,
  releasePlan,
  removeDraftLine,
  retireAsset,
  deleteAsset,
  restoreSample,
  saveFailureCode,
  setFailureCodeActive,
  saveMeter,
  recordReading,
  setPlanTrigger,
  logDowntime,
  saveChecklistTemplate,
  assignWorkOrder,
  saveCapitalNote,
  attachChecklist,
  recordChecklist,
  saveAsset,
  moveAsset,
  returnPart,
  savePart,
  setAssetStatus,
  setCondition,
  setWoStatus,
  type LedgerData,
  type LedgerSnapshot,
  type Mutation,
} from "@/lib/cmms/mutate";
import { seed } from "@/lib/cmms/seed";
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

export type LedgerWrite<T> = {
  error: string | null;
  value: T | null;
  snapshot: LedgerSnapshot;
};

type Row = {
  revision: number | string;
  customized: boolean;
  doc: LedgerData | string;
};

function parseDoc(doc: LedgerData | string): LedgerData {
  const data = (typeof doc === "string" ? JSON.parse(doc) : doc) as LedgerData;
  return {
    ...data,
    assets: migrateAssets(data.assets ?? []),
    failureCodes:
      Array.isArray(data.failureCodes) && data.failureCodes.length > 0
        ? data.failureCodes
        : defaultFailureCodes(),
    meters: Array.isArray(data.meters) ? data.meters : [],
    meterReadings: Array.isArray(data.meterReadings) ? data.meterReadings : [],
    downtimeEvents: Array.isArray(data.downtimeEvents) ? data.downtimeEvents : [],
    checklistTemplates: Array.isArray(data.checklistTemplates) ? data.checklistTemplates : [],
    checklistRuns: Array.isArray(data.checklistRuns) ? data.checklistRuns : [],
    capitalNotes: Array.isArray(data.capitalNotes) ? data.capitalNotes : [],
  };
}

function toSnapshot(row: Row): LedgerSnapshot {
  return {
    ...parseDoc(row.doc),
    revision: Number(row.revision),
    customized: Boolean(row.customized),
  };
}

async function ensure(sql: Sql): Promise<Row> {
  const existing = await sql<Row>`
    select revision, customized, doc from cmms_ledger where id = 1 for update
  `;
  if (existing[0]) return existing[0];
  const fresh = seed();
  await sql`
    insert into cmms_ledger (id, revision, customized, doc)
    values (1, 1, false, ${JSON.stringify(fresh)}::jsonb)
    on conflict (id) do nothing
  `;
  const again = await sql<Row>`
    select revision, customized, doc from cmms_ledger where id = 1 for update
  `;
  if (!again[0]) throw new Error("The plant ledger row was not created.");
  return again[0];
}

function deny(data: LedgerData, error: string): Mutation<null> {
  return { error, data, value: null };
}

function stamp(before: LedgerData, after: LedgerData, actor: SessionUser): LedgerData {
  const beforeMoves = new Set(before.stockMoves.map((move) => move.id));
  const stockMoves = after.stockMoves.map((move) =>
    beforeMoves.has(move.id) ? move : { ...move, by: actor.name },
  );
  const beforeWo = new Map(before.workOrders.map((wo) => [wo.id, wo]));
  const workOrders = after.workOrders.map((wo) => {
    const prev = beforeWo.get(wo.id);
    if (!prev) {
      return {
        ...wo,
        reportedBy: wo.reportedBy === "Planner" ? actor.name : wo.reportedBy,
      };
    }
    if (prev.status !== "completed" && wo.status === "completed") {
      return { ...wo, completedBy: actor.name };
    }
    return wo;
  });
  const beforePo = new Map(before.purchaseOrders.map((po) => [po.id, po]));
  const purchaseOrders = after.purchaseOrders.map((po) => {
    const prev = beforePo.get(po.id);
    const history = po.history ?? [];
    if (!prev) {
      return {
        ...po,
        history: [...history, { at: todayISO(), action: "Created", by: actor.name }],
      };
    }
    if (prev.status !== po.status) {
      return {
        ...po,
        history: [...history, { at: todayISO(), action: po.status, by: actor.name }],
      };
    }
    return po;
  });
  return { ...after, stockMoves, workOrders, purchaseOrders };
}

function ownOrder(actor: SessionUser, assignee: string | undefined, data: LedgerData) {
  if (!assignee) return deny(data, "You can only update work assigned to you.");
  if (!canTouchAssignee(actor.role, assignee, actor.name)) {
    return deny(data, "You can only update work assigned to you.");
  }
  return null;
}

async function commit<T>(
  action: LedgerAction,
  run: (data: LedgerData, actor: SessionUser) => Mutation<T>,
): Promise<LedgerWrite<T>> {
  const actor = await assertLedgerAccess();
  return withTransaction(async (sql) => {
    const row = await ensure(sql);
    const current = structuredClone(parseDoc(row.doc));
    if (!can(actor.role, action)) {
      return {
        error: "You don't have permission to do that.",
        value: null,
        snapshot: toSnapshot(row),
      };
    }
    const result = run(current, actor);
    if (result.error) {
      return { error: result.error, value: null, snapshot: toSnapshot(row) };
    }
    const stamped = stamp(current, result.data, actor);
    const updated = await sql<{ revision: number | string }>`
      update cmms_ledger
      set revision = revision + 1,
          customized = true,
          doc = ${JSON.stringify(stamped)}::jsonb
      where id = 1
      returning revision
    `;
    return {
      error: null,
      value: result.value,
      snapshot: {
        ...stamped,
        revision: Number(updated[0]?.revision ?? Number(row.revision) + 1),
        customized: true,
      },
    };
  });
}

export async function readLedger(): Promise<LedgerSnapshot> {
  await assertLedgerAccess();
  return withTransaction(async (sql) => toSnapshot(await ensure(sql)));
}

export async function readRevision(): Promise<number> {
  await assertLedgerAccess();
  return withTransaction(async (sql) => Number((await ensure(sql)).revision));
}

export function writeWorkOrder(input: CreateWoInput) {
  return commit("work.create", (data, actor) =>
    createWorkOrder(data, actor.role === "technician" ? { ...input, assignee: actor.name } : input),
  );
}

export function writeWoStatus(id: string, status: WoStatus) {
  return commit("work.update", (data, actor) => {
    const wo = data.workOrders.find((item) => item.id === id);
    const blocked = wo ? ownOrder(actor, wo.assignee, data) : null;
    if (blocked?.error) return blocked;
    return setWoStatus(data, id, status);
  });
}

export function writeComplete(id: string, close: CloseWoInput) {
  return commit("work.update", (data, actor) => {
    const wo = data.workOrders.find((item) => item.id === id);
    const blocked = wo ? ownOrder(actor, wo.assignee, data) : null;
    if (blocked?.error) return blocked;
    return completeWorkOrder(data, id, close);
  });
}

export function writeSaveAsset(input: AssetInput) {
  return commit("asset.edit", (data) => saveAsset(data, input));
}

export function writeMoveAsset(id: string, parentId: string | null) {
  return commit("asset.edit", (data) => moveAsset(data, id, parentId));
}

export function writeRetireAsset(id: string) {
  return commit("asset.edit", (data) => retireAsset(data, id));
}

export function writeDeleteAsset(id: string) {
  return commit("asset.edit", (data) => deleteAsset(data, id));
}

export function writeCapitalNote(input: { assetId: string; note: string; targetYear?: number }) {
  return commit("asset.edit", (data) => saveCapitalNote(data, input));
}

export function writeAssign(id: string, assignee: string) {
  return commit("work.assign", (data) => assignWorkOrder(data, id, assignee));
}

export function writeChecklistTemplate(input: { name: string; items: CheckItem[] }) {
  return commit("checklist.edit", (data) => saveChecklistTemplate(data, input));
}

export function writeAttachChecklist(planId: string, templateId: string) {
  return commit("checklist.edit", (data) => attachChecklist(data, planId, templateId));
}

export function writeChecklistRun(input: { templateId: string; woId: string; answers: CheckAnswer[] }) {
  return commit("checklist.fill", (data, actor) =>
    recordChecklist(data, { ...input, by: actor.name }),
  );
}

export function writeDowntime(input: {
  assetId: string;
  start: string;
  end?: string;
  planned: boolean;
  reason: string;
  woId?: string;
}) {
  return commit("downtime.log", (data) => logDowntime(data, input));
}

export function writeSaveMeter(input: { assetId: string; name: string; unit: MeterUnit }) {
  return commit("asset.edit", (data) => saveMeter(data, input));
}

export function writeMeterReading(input: { meterId: string; value: number; at: string }) {
  return commit("meter.read", (data, actor) =>
    recordReading(data, { ...input, by: actor.name }),
  );
}

export function writePlanTrigger(input: {
  planId: string;
  trigger: PmTrigger;
  meterId?: string;
  meterInterval?: number;
}) {
  return commit("asset.edit", (data) => setPlanTrigger(data, input));
}

export function writeSaveFailureCode(input: {
  id?: string;
  kind: FailureCodeKind;
  code: string;
  label: string;
}) {
  return commit("codes.edit", (data) => saveFailureCode(data, input));
}

export function writeFailureCodeActive(id: string, active: boolean) {
  return commit("codes.edit", (data) => setFailureCodeActive(data, id, active));
}

export function writeAssetStatus(id: string, status: AssetStatus) {
  return commit("asset.edit", (data) => setAssetStatus(data, id, status));
}

export function writeCondition(id: string, condition: number) {
  return commit("asset.edit", (data) => setCondition(data, id, condition));
}

export function writeRuntime(id: string, hours: number) {
  return commit("asset.edit", (data) => logRuntime(data, id, hours));
}

export function writeRelease(planId: string) {
  return commit("plan.release", (data) => releasePlan(data, planId));
}

export function writeRestore() {
  return commit("restore", () => restoreSample());
}

export function writePart(input: PartInput) {
  return commit("parts.edit", (data) => savePart(data, input));
}

export function writeAdjust(partId: string, delta: number, note: string) {
  return commit("parts.edit", (data) => adjustStock(data, partId, delta, note));
}

export function writeIssue(woId: string, partId: string, qty: number): Promise<LedgerWrite<null>> {
  return commit("parts.issue", (data, actor) => {
    const wo = data.workOrders.find((item) => item.id === woId);
    if (actor.role === "technician") {
      const blocked = wo ? ownOrder(actor, wo.assignee, data) : deny(data, "Work order not found.");
      if (blocked?.error) return blocked;
    }
    return issuePart(data, woId, partId, qty);
  });
}

export function writeReturn(woId: string, lineId: string, qty: number): Promise<LedgerWrite<null>> {
  return commit("parts.issue", (data, actor) => {
    const wo = data.workOrders.find((item) => item.id === woId);
    if (actor.role === "technician") {
      const blocked = wo ? ownOrder(actor, wo.assignee, data) : deny(data, "Work order not found.");
      if (blocked?.error) return blocked;
    }
    return returnPart(data, woId, lineId, qty);
  });
}

export function writePurchaseOrder(input: { vendor: string; notes: string; lines: PoLineInput[] }) {
  return commit("po.plan", (data) => createPurchaseOrder(data, input));
}

export function writeAddDraftLine(poId: string, partId: string, qty: number) {
  return commit("po.plan", (data) => addDraftLine(data, poId, partId, qty));
}

export function writeRemoveDraftLine(poId: string, lineId: string) {
  return commit("po.plan", (data) => removeDraftLine(data, poId, lineId));
}

export function writeIssuePurchaseOrder(poId: string) {
  return commit("po.plan", (data) => issuePurchaseOrder(data, poId));
}

export function writeReceive(poId: string, receipts: { lineId: string; qty: number }[]) {
  return commit("po.receive", (data) => receivePurchaseOrder(data, poId, receipts));
}

export function writeClosePurchaseOrder(poId: string) {
  return commit("po.plan", (data) => closePurchaseOrder(data, poId));
}

export function writeCancelPurchaseOrder(poId: string) {
  return commit("po.plan", (data) => cancelPurchaseOrder(data, poId));
}

export function writeDraftLowStock() {
  return commit("po.plan", (data) => draftLowStock(data));
}

export async function importBrowserLedger(
  raw: unknown,
  force: boolean,
): Promise<LedgerWrite<boolean>> {
  const actor = await assertLedgerAccess();
  if (!can(actor.role, "restore")) {
    const snapshot = await readLedger();
    return { error: "You don't have permission to do that.", value: false, snapshot };
  }
  const incoming = ledgerFromUnknown(raw);
  if (!incoming) {
    const snapshot = await readLedger();
    return { error: "That browser copy could not be read.", value: false, snapshot };
  }
  return withTransaction(async (sql) => {
    const row = await ensure(sql);
    if (row.customized && !force) {
      return {
        error: null,
        value: false,
        snapshot: toSnapshot(row),
      };
    }
    const updated = await sql<{ revision: number | string }>`
      update cmms_ledger
      set revision = revision + 1,
          customized = true,
          doc = ${JSON.stringify(incoming)}::jsonb
      where id = 1
      returning revision
    `;
    return {
      error: null,
      value: true,
      snapshot: {
        ...incoming,
        revision: Number(updated[0]?.revision ?? Number(row.revision) + 1),
        customized: true,
      },
    };
  });
}
