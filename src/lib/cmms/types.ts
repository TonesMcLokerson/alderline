export const AREAS = ["Melt", "Cast", "Roll", "Finish", "Utilities", "Yard"] as const;

export type Area = (typeof AREAS)[number];
export type Criticality = "A" | "B" | "C";
export type AssetStatus = "running" | "degraded" | "down" | "standby";
export const ASSET_LEVELS = ["site", "area", "line", "machine", "component"] as const;
export type AssetLevel = (typeof ASSET_LEVELS)[number];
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
  /** Missing on older ledgers. Those assets stay at the top of the tree. */
  parentId?: string | null;
  /** Missing on older ledgers. Those assets are treated as machines. */
  level?: AssetLevel;
  retired?: boolean;
  /** Missing on older assets. Plans still carry their own trade. */
  trade?: string;
};

export type AssetInput = {
  id?: string;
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
  parentId: string | null;
  level: AssetLevel;
};

export type WoPartLine = {
  id: string;
  partId: string;
  qty: number;
  unitCost: number;
};

export type FailureCodeKind = "problem" | "cause" | "remedy";

export type FailureCode = {
  id: string;
  kind: FailureCodeKind;
  code: string;
  label: string;
  active: boolean;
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
  /** Parts issued from the storeroom. Older orders may only have partsCost. */
  partsUsed?: WoPartLine[];
  notes: string;
  completedBy?: string;
  /** Set when a break-fix order is closed. Missing on older closures, which count as uncoded. */
  problemCode?: string;
  causeCode?: string;
  remedyCode?: string;
};

export type Part = {
  id: string;
  number: string;
  description: string;
  manufacturer: string;
  vendor: string;
  bin: string;
  unitCost: number;
  onHand: number;
  minQty: number;
  reorderQty: number;
  assetIds: string[];
};

export type StockReason = "receive" | "issue" | "return" | "adjust";

export type StockMove = {
  id: string;
  partId: string;
  at: string;
  /** Signed: receipts and returns are positive, issues are negative. */
  qty: number;
  reason: StockReason;
  note: string;
  woId?: string;
  poId?: string;
  by?: string;
};

export type PoStatus = "draft" | "issued" | "partial" | "received" | "closed" | "cancelled";

export type PoLine = {
  id: string;
  partId: string;
  qtyOrdered: number;
  qtyReceived: number;
  unitCost: number;
};

export type PurchaseOrder = {
  id: string;
  number: string;
  vendor: string;
  status: PoStatus;
  createdAt: string;
  issuedAt?: string;
  notes: string;
  lines: PoLine[];
  history?: { at: string; action: string; by: string }[];
};

export type PartInput = {
  id?: string;
  number: string;
  description: string;
  manufacturer: string;
  vendor: string;
  bin: string;
  unitCost: number;
  onHand: number;
  minQty: number;
  reorderQty: number;
  assetIds: string[];
};

export type PoLineInput = {
  partId: string;
  qty: number;
  unitCost: number;
};

export type MeterUnit = "hours" | "cycles" | "tons" | "counts";

export type Meter = {
  id: string;
  assetId: string;
  name: string;
  unit: MeterUnit;
};

export type MeterReading = {
  id: string;
  meterId: string;
  value: number;
  at: string;
  by: string;
};

export type PmTrigger = "calendar" | "meter" | "first";

export type PmPlan = {
  id: string;
  assetId: string;
  title: string;
  intervalDays: number;
  lastDone: string;
  nextDue: string;
  trade: string;
  estimatedHours: number;
  /** Missing on older plans. Those stay on the calendar interval. */
  trigger?: PmTrigger;
  meterId?: string;
  meterInterval?: number;
  /** Meter value when the plan was last completed. */
  lastMeter?: number;
  checklistId?: string;
};

export type CheckKind = "passfail" | "number" | "text";

export type CheckItem = {
  id: string;
  prompt: string;
  kind: CheckKind;
  min?: number;
  max?: number;
};

export type ChecklistTemplate = {
  id: string;
  name: string;
  items: CheckItem[];
};

export type CheckAnswer = {
  itemId: string;
  pass?: boolean;
  number?: number;
  text?: string;
};

export type ChecklistRun = {
  id: string;
  templateId: string;
  woId: string;
  at: string;
  by: string;
  answers: CheckAnswer[];
};

export type DowntimeEvent = {
  id: string;
  assetId: string;
  /** ISO time. */
  start: string;
  end?: string;
  planned: boolean;
  reason: string;
  woId?: string;
};

export type CapitalNote = {
  assetId: string;
  note: string;
  targetYear?: number;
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
  problemCode?: string;
  causeCode?: string;
  remedyCode?: string;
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
