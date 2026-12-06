import { withTransaction, type Sql } from "@/lib/db";
import { assertLedgerAccess } from "@/lib/cmms/ledger-access.server";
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
  restoreSample,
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
  AssetStatus,
  CloseWoInput,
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
  if (typeof doc === "string") return JSON.parse(doc) as LedgerData;
  return doc;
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

async function commit<T>(run: (data: LedgerData) => Mutation<T>): Promise<LedgerWrite<T>> {
  assertLedgerAccess();
  return withTransaction(async (sql) => {
    const row = await ensure(sql);
    const current = structuredClone(parseDoc(row.doc));
    const result = run(current);
    if (result.error) {
      return { error: result.error, value: null, snapshot: toSnapshot(row) };
    }
    const updated = await sql<{ revision: number | string }>`
      update cmms_ledger
      set revision = revision + 1,
          customized = true,
          doc = ${JSON.stringify(result.data)}::jsonb
      where id = 1
      returning revision
    `;
    return {
      error: null,
      value: result.value,
      snapshot: {
        ...result.data,
        revision: Number(updated[0]?.revision ?? Number(row.revision) + 1),
        customized: true,
      },
    };
  });
}

export async function readLedger(): Promise<LedgerSnapshot> {
  assertLedgerAccess();
  return withTransaction(async (sql) => toSnapshot(await ensure(sql)));
}

export async function readRevision(): Promise<number> {
  assertLedgerAccess();
  return withTransaction(async (sql) => Number((await ensure(sql)).revision));
}

export function writeWorkOrder(input: CreateWoInput) {
  return commit((data) => createWorkOrder(data, input));
}

export function writeWoStatus(id: string, status: WoStatus) {
  return commit((data) => setWoStatus(data, id, status));
}

export function writeComplete(id: string, close: CloseWoInput) {
  return commit((data) => completeWorkOrder(data, id, close));
}

export function writeAssetStatus(id: string, status: AssetStatus) {
  return commit((data) => setAssetStatus(data, id, status));
}

export function writeCondition(id: string, condition: number) {
  return commit((data) => setCondition(data, id, condition));
}

export function writeRuntime(id: string, hours: number) {
  return commit((data) => logRuntime(data, id, hours));
}

export function writeRelease(planId: string) {
  return commit((data) => releasePlan(data, planId));
}

export function writeRestore() {
  return commit(() => restoreSample());
}

export function writePart(input: PartInput) {
  return commit((data) => savePart(data, input));
}

export function writeAdjust(partId: string, delta: number, note: string) {
  return commit((data) => adjustStock(data, partId, delta, note));
}

export function writeIssue(woId: string, partId: string, qty: number) {
  return commit((data) => issuePart(data, woId, partId, qty));
}

export function writeReturn(woId: string, lineId: string, qty: number) {
  return commit((data) => returnPart(data, woId, lineId, qty));
}

export function writePurchaseOrder(input: { vendor: string; notes: string; lines: PoLineInput[] }) {
  return commit((data) => createPurchaseOrder(data, input));
}

export function writeAddDraftLine(poId: string, partId: string, qty: number) {
  return commit((data) => addDraftLine(data, poId, partId, qty));
}

export function writeRemoveDraftLine(poId: string, lineId: string) {
  return commit((data) => removeDraftLine(data, poId, lineId));
}

export function writeIssuePurchaseOrder(poId: string) {
  return commit((data) => issuePurchaseOrder(data, poId));
}

export function writeReceive(poId: string, receipts: { lineId: string; qty: number }[]) {
  return commit((data) => receivePurchaseOrder(data, poId, receipts));
}

export function writeClosePurchaseOrder(poId: string) {
  return commit((data) => closePurchaseOrder(data, poId));
}

export function writeCancelPurchaseOrder(poId: string) {
  return commit((data) => cancelPurchaseOrder(data, poId));
}

export function writeDraftLowStock() {
  return commit((data) => draftLowStock(data));
}

export async function importBrowserLedger(
  raw: unknown,
  force: boolean,
): Promise<LedgerWrite<boolean>> {
  assertLedgerAccess();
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
