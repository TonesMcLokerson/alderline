export const AREAS = ["Melt", "Cast", "Roll", "Finish", "Utilities", "Yard"] as const;

export type Area = (typeof AREAS)[number];
export type Criticality = "A" | "B" | "C";
export type AssetStatus = "running" | "degraded" | "down" | "standby";
export type WoType = "corrective" | "preventive" | "inspection";
export type WoStatus = "open" | "in_progress" | "waiting_parts" | "completed" | "cancelled";
export type Priority = "emergency" | "high" | "medium" | "low";
export type Recommendation = "Replace" | "Plan replace" | "Watch" | "Run";

export type Asset = {
  id: string;
  tag: string;
  name: string;
  area: Area;
  system: string;
  criticality: Criticality;
  status: AssetStatus;
  manufacturer: string;
  model: string;
  installed: string;
  designLifeYears: number;
  condition: number;
  runtimeHours: number;
  replacementCost: number;
};

export type WorkOrder = {
  id: string;
  number: string;
  assetId: string;
  planId?: string;
  type: WoType;
  status: WoStatus;
  priority: Priority;
  title: string;
  description: string;
  failureCode?: string;
  reportedBy: string;
  assignee: string;
  openedAt: string;
  dueAt: string;
  completedAt?: string;
  laborHours: number;
  downtimeHours: number;
  partsCost: number;
  notes: string;
};

export type PmPlan = {
  id: string;
  assetId: string;
  title: string;
  intervalDays: number;
  lastDone: string;
  nextDue: string;
  trade: string;
  estimatedHours: number;
};

export type Technician = {
  id: string;
  name: string;
  trade: string;
  shift: string;
};

export type Composer = {
  assetId?: string;
  type?: WoType;
  priority?: Priority;
};

export type CreateWoInput = {
  assetId: string;
  type: WoType;
  priority: Priority;
  title: string;
  description: string;
  failureCode?: string;
  assignee: string;
  dueAt: string;
  planId?: string;
  reportedBy?: string;
  takeDown: boolean;
};

export type CloseWoInput = {
  laborHours: number;
  downtimeHours: number;
  partsCost: number;
  notes: string;
  returnToService: boolean;
};

export const FAILURE_CODES = [
  { code: "BRG", label: "Bearing" },
  { code: "SEAL", label: "Seal or leak" },
  { code: "ELC", label: "Electrical" },
  { code: "CTL", label: "Controls" },
  { code: "WER", label: "Wear" },
  { code: "MSC", label: "Alignment" },
  { code: "OVR", label: "Overload" },
  { code: "UNK", label: "Unspecified" },
] as const;

export const SHOP_RATE = 95;
