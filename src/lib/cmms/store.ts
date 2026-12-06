import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addDaysISO, todayISO } from "@/lib/cmms/format";
import { seed } from "@/lib/cmms/seed";
import type {
  AssetStatus,
  CloseWoInput,
  Composer,
  CreateWoInput,
  PmPlan,
  Priority,
  Technician,
  WoStatus,
  WorkOrder,
  Asset,
} from "@/lib/cmms/types";

type Data = {
  assets: Asset[];
  workOrders: WorkOrder[];
  plans: PmPlan[];
  technicians: Technician[];
  nextWo: number;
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
                  a.id === input.assetId ? { ...a, status: a.status === "down" ? "down" : downStatus(input.priority) } : a,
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
                p.id === wo.planId ? { ...p, lastDone: today, nextDue: addDaysISO(today, p.intervalDays) } : p,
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
            a.id === id ? { ...a, condition: Math.max(0, Math.min(100, Math.round(condition))) } : a,
          ),
        })),
      logRuntime: (id, hours) => {
        if (!Number.isFinite(hours) || hours <= 0) return;
        set((s) => ({
          assets: s.assets.map((a) =>
            a.id === id ? { ...a, runtimeHours: Math.round((a.runtimeHours + hours) * 10) / 10 } : a,
          ),
        }));
      },
      releasePlan: (planId) => {
        const state = get();
        const plan = state.plans.find((p) => p.id === planId);
        if (!plan) return null;
        const existing = state.workOrders.find((wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled");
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
    }),
    {
      name: "alderline-cmms-v1",
      skipHydration: true,
      partialize: (s) => ({
        assets: s.assets,
        workOrders: s.workOrders,
        plans: s.plans,
        technicians: s.technicians,
        nextWo: s.nextWo,
      }),
      merge: (persisted, current) => {
        const data = persisted as Partial<Data> | undefined;
        if (!data?.assets || !data.workOrders || !data.plans || !data.technicians) return current;
        return {
          ...current,
          assets: data.assets,
          workOrders: data.workOrders,
          plans: data.plans,
          technicians: data.technicians,
          nextWo: data.nextWo ?? current.nextWo,
          composer: null,
          completingId: null,
        };
      },
    },
  ),
);

export function openPlanWork(planId: string, workOrders: WorkOrder[]) {
  return workOrders.find((wo) => wo.planId === planId && wo.status !== "completed" && wo.status !== "cancelled");
}
