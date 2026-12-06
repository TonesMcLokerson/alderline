import { create } from "zustand";
import {
  addDraftLineOnLedger,
  adjustStockOnLedger,
  cancelPurchaseOrderOnLedger,
  closePurchaseOrderOnLedger,
  completeWorkOrderOnLedger,
  createPurchaseOrderOnLedger,
  createWorkOrderOnLedger,
  draftLowStockOnLedger,
  fetchLedger,
  fetchRevision,
  importLedgerOnServer,
  issuePartOnLedger,
  issuePurchaseOrderOnLedger,
  logRuntimeOnLedger,
  receivePurchaseOrderOnLedger,
  releasePlanOnLedger,
  removeDraftLineOnLedger,
  restoreLedger,
  returnPartOnLedger,
  savePartOnLedger,
  setAssetStatusOnLedger,
  setConditionOnLedger,
  setWoStatusOnLedger,
  type LedgerSnapshot,
} from "@/lib/cmms/ledger-api";
import { emptyLedger, ledgerFromUnknown, type LedgerData } from "@/lib/cmms/mutate";
import type {
  AssetStatus,
  CloseWoInput,
  Composer,
  CreateWoInput,
  PartInput,
  PoLineInput,
  WoStatus,
  WorkOrder,
} from "@/lib/cmms/types";

const BROWSER_LEDGER_KEY = "alderline-cmms-v1";
const IMPORT_CHOICE_KEY = "alderline-import-choice";
const POLL_MS = 3000;

type CmmsState = LedgerData & {
  revision: number;
  customized: boolean;
  ready: boolean;
  loadError: string;
  writes: number;
  importOffer: LedgerData | null;
  composer: Composer | null;
  completingId: string | null;
  openComposer: (composer?: Composer) => void;
  closeComposer: () => void;
  startComplete: (id: string) => void;
  closeComplete: () => void;
  applySnapshot: (snapshot: LedgerSnapshot) => void;
  startSync: () => () => void;
  dismissImport: () => void;
  importBrowserCopy: (force: boolean) => Promise<string | null>;
  createWorkOrder: (input: CreateWoInput) => Promise<string>;
  setWoStatus: (id: string, status: WoStatus) => Promise<void>;
  completeWorkOrder: (id: string, close: CloseWoInput) => Promise<void>;
  setAssetStatus: (id: string, status: AssetStatus) => Promise<void>;
  setCondition: (id: string, condition: number) => Promise<void>;
  logRuntime: (id: string, hours: number) => Promise<void>;
  releasePlan: (planId: string) => Promise<string | null>;
  restoreSample: () => Promise<void>;
  savePart: (input: PartInput) => Promise<string | null>;
  adjustStock: (partId: string, delta: number, note: string) => Promise<string | null>;
  issuePart: (woId: string, partId: string, qty: number) => Promise<string | null>;
  returnPart: (woId: string, lineId: string, qty: number) => Promise<string | null>;
  createPurchaseOrder: (input: {
    vendor: string;
    notes: string;
    lines: PoLineInput[];
  }) => Promise<{ id: string } | { error: string }>;
  addDraftLine: (poId: string, partId: string, qty: number) => Promise<string | null>;
  removeDraftLine: (poId: string, lineId: string) => Promise<void>;
  issuePurchaseOrder: (poId: string) => Promise<string | null>;
  receivePurchaseOrder: (
    poId: string,
    receipts: { lineId: string; qty: number }[],
  ) => Promise<string | null>;
  closePurchaseOrder: (poId: string) => Promise<string | null>;
  cancelPurchaseOrder: (poId: string) => Promise<string | null>;
  draftLowStock: () => Promise<string[]>;
};

function applySnapshot(snapshot: LedgerSnapshot) {
  const { revision, customized, ...data } = snapshot;
  return { ...data, revision, customized, ready: true, loadError: "" };
}

function readBrowserCopy(): LedgerData | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(BROWSER_LEDGER_KEY);
    if (!raw) return null;
    return ledgerFromUnknown(JSON.parse(raw));
  } catch {
    return null;
  }
}

function importChoice() {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(IMPORT_CHOICE_KEY);
}

async function tracked<T>(run: () => Promise<T>): Promise<T> {
  useCmms.setState((state) => ({ writes: state.writes + 1 }));
  try {
    return await run();
  } finally {
    useCmms.setState((state) => ({ writes: Math.max(0, state.writes - 1) }));
  }
}

export const useCmms = create<CmmsState>()((set, get) => ({
  ...emptyLedger(),
  revision: 0,
  customized: false,
  ready: false,
  loadError: "",
  writes: 0,
  importOffer: null,
  composer: null,
  completingId: null,
  openComposer: (composer) => set({ composer: composer ?? {} }),
  closeComposer: () => set({ composer: null }),
  startComplete: (id) => set({ completingId: id }),
  closeComplete: () => set({ completingId: null }),
  applySnapshot: (snapshot) => set(applySnapshot(snapshot)),
  startSync: () => {
    let stopped = false;
    const pull = async (force: boolean) => {
      if (stopped) return;
      try {
        if (!force && get().writes > 0) return;
        if (!force) {
          const revision = await fetchRevision();
          if (stopped || revision === get().revision) return;
        }
        const snapshot = await fetchLedger();
        if (stopped || get().writes > 0) return;
        set(applySnapshot(snapshot));
      } catch (err) {
        if (!get().ready) {
          set({
            ready: true,
            loadError: err instanceof Error ? err.message : "The plant ledger is not reachable.",
          });
        }
      }
    };
    void pull(true).then(() => {
      if (stopped || importChoice()) return;
      const copy = readBrowserCopy();
      if (copy) set({ importOffer: copy });
    });
    const timer = setInterval(() => {
      void pull(false);
    }, POLL_MS);
    const onFocus = () => {
      void pull(false);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  },
  dismissImport: () => {
    localStorage.setItem(IMPORT_CHOICE_KEY, "kept");
    set({ importOffer: null });
  },
  importBrowserCopy: async (force) => {
    const copy = get().importOffer ?? readBrowserCopy();
    if (!copy) return "This browser has no private ledger to copy.";
    const result = await tracked(() => importLedgerOnServer({ data: { raw: copy, force } }));
    set(applySnapshot(result.snapshot));
    if (result.error) return result.error;
    if (!result.value) {
      return "The shared plant already has its own ledger. Confirm again to replace it with this browser's copy.";
    }
    localStorage.setItem(IMPORT_CHOICE_KEY, "imported");
    set({ importOffer: null });
    return null;
  },
  createWorkOrder: async (input) => {
    const result = await tracked(() => createWorkOrderOnLedger({ data: input }));
    set({ ...applySnapshot(result.snapshot), composer: null });
    if (result.error || !result.value) throw new Error(result.error ?? "Could not open the order.");
    return result.value;
  },
  setWoStatus: async (id, status) => {
    const result = await tracked(() => setWoStatusOnLedger({ data: { id, status } }));
    set(applySnapshot(result.snapshot));
  },
  completeWorkOrder: async (id, close) => {
    const result = await tracked(() => completeWorkOrderOnLedger({ data: { id, close } }));
    set({ ...applySnapshot(result.snapshot), completingId: null });
  },
  setAssetStatus: async (id, status) => {
    const result = await tracked(() => setAssetStatusOnLedger({ data: { id, status } }));
    set(applySnapshot(result.snapshot));
  },
  setCondition: async (id, condition) => {
    const result = await tracked(() => setConditionOnLedger({ data: { id, condition } }));
    set(applySnapshot(result.snapshot));
  },
  logRuntime: async (id, hours) => {
    const result = await tracked(() => logRuntimeOnLedger({ data: { id, hours } }));
    set(applySnapshot(result.snapshot));
  },
  releasePlan: async (planId) => {
    const result = await tracked(() => releasePlanOnLedger({ data: { planId } }));
    set(applySnapshot(result.snapshot));
    return result.value;
  },
  restoreSample: async () => {
    const result = await tracked(() => restoreLedger());
    set({ ...applySnapshot(result.snapshot), composer: null, completingId: null });
  },
  savePart: async (input) => {
    const result = await tracked(() => savePartOnLedger({ data: input }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  adjustStock: async (partId, delta, note) => {
    const result = await tracked(() => adjustStockOnLedger({ data: { partId, delta, note } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  issuePart: async (woId, partId, qty) => {
    const result = await tracked(() => issuePartOnLedger({ data: { woId, partId, qty } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  returnPart: async (woId, lineId, qty) => {
    const result = await tracked(() => returnPartOnLedger({ data: { woId, lineId, qty } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  createPurchaseOrder: async (input) => {
    const result = await tracked(() => createPurchaseOrderOnLedger({ data: input }));
    set(applySnapshot(result.snapshot));
    if (result.error || !result.value)
      return { error: result.error ?? "Could not create the order." };
    return { id: result.value };
  },
  addDraftLine: async (poId, partId, qty) => {
    const result = await tracked(() => addDraftLineOnLedger({ data: { poId, partId, qty } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  removeDraftLine: async (poId, lineId) => {
    const result = await tracked(() => removeDraftLineOnLedger({ data: { poId, lineId } }));
    set(applySnapshot(result.snapshot));
  },
  issuePurchaseOrder: async (poId) => {
    const result = await tracked(() => issuePurchaseOrderOnLedger({ data: { poId } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  receivePurchaseOrder: async (poId, receipts) => {
    const result = await tracked(() => receivePurchaseOrderOnLedger({ data: { poId, receipts } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  closePurchaseOrder: async (poId) => {
    const result = await tracked(() => closePurchaseOrderOnLedger({ data: { poId } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  cancelPurchaseOrder: async (poId) => {
    const result = await tracked(() => cancelPurchaseOrderOnLedger({ data: { poId } }));
    set(applySnapshot(result.snapshot));
    return result.error;
  },
  draftLowStock: async () => {
    const result = await tracked(() => draftLowStockOnLedger());
    set(applySnapshot(result.snapshot));
    return result.value ?? [];
  },
}));

export function openPlanWork(planId: string, workOrders: WorkOrder[]) {
  return workOrders.find(
    (wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled",
  );
}
