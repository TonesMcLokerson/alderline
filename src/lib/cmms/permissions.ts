export const ROLES = ["admin", "planner", "technician", "storeroom", "readonly"] as const;

export type Role = (typeof ROLES)[number];

export type LedgerAction =
  | "restore"
  | "work.create"
  | "work.update"
  | "plan.release"
  | "asset.edit"
  | "parts.edit"
  | "parts.issue"
  | "po.plan"
  | "po.receive"
  | "users"
  | "codes.edit"
  | "meter.read"
  | "downtime.log"
  | "checklist.edit"
  | "checklist.fill"
  | "work.assign";

const ALL: LedgerAction[] = [
  "restore",
  "work.create",
  "work.update",
  "plan.release",
  "asset.edit",
  "parts.edit",
  "parts.issue",
  "po.plan",
  "po.receive",
  "users",
  "codes.edit",
  "meter.read",
  "downtime.log",
  "checklist.edit",
  "checklist.fill",
  "work.assign",
];

const GRANTED: Record<Role, readonly LedgerAction[]> = {
  admin: ALL,
  planner: [
    "work.create",
    "work.update",
    "plan.release",
    "asset.edit",
    "parts.issue",
    "po.plan",
    "codes.edit",
    "meter.read",
    "downtime.log",
    "checklist.edit",
    "checklist.fill",
    "work.assign",
  ],
  technician: ["work.create", "work.update", "parts.issue", "meter.read", "downtime.log", "checklist.fill"],
  storeroom: ["parts.edit", "parts.issue", "po.receive"],
  readonly: [],
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function roleLabel(role: Role) {
  switch (role) {
    case "admin":
      return "Admin";
    case "planner":
      return "Planner";
    case "technician":
      return "Technician";
    case "storeroom":
      return "Storeroom";
    case "readonly":
      return "Read-only";
  }
}

export function can(role: Role, action: LedgerAction) {
  return GRANTED[role].includes(action);
}

/** Technician changes apply only to orders assigned to them. Other roles that hold the action may touch any order. */
export function canTouchAssignee(role: Role, assignee: string, actorName: string) {
  if (role === "technician") return assignee === actorName;
  return role === "admin" || role === "planner" || role === "storeroom";
}

export const LOCKOUT_FAILURES = 8;
export const LOCKOUT_MINUTES = 15;

export function isLockedOut(recentFailures: number) {
  return recentFailures >= LOCKOUT_FAILURES;
}
