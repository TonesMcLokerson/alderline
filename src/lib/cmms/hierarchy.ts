import { isOpenStatus } from "@/lib/cmms/format";
import { woSpend } from "@/lib/cmms/metrics";
import {
  ASSET_LEVELS,
  type Area,
  type Asset,
  type AssetInput,
  type AssetLevel,
  type PmPlan,
  type WorkOrder,
} from "@/lib/cmms/types";

export function isAssetLevel(value: unknown): value is AssetLevel {
  return typeof value === "string" && (ASSET_LEVELS as readonly string[]).includes(value);
}

export function levelLabel(level: AssetLevel) {
  switch (level) {
    case "site":
      return "Site";
    case "area":
      return "Area";
    case "line":
      return "Line";
    case "machine":
      return "Machine";
    case "component":
      return "Component";
  }
}

/**
 * Older ledgers have no parent and no level. They stay at the top of the tree
 * as machines. This does not invent parents for a plant that was already loaded.
 */
export function migrateAssets(raw: unknown[]): Asset[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const asset = item as Partial<Asset>;
    if (!asset.id || !asset.tag || !asset.name) return [];
    const parentId = typeof asset.parentId === "string" && asset.parentId ? asset.parentId : null;
    return [
      {
        ...(asset as Asset),
        parentId,
        level: isAssetLevel(asset.level) ? asset.level : "machine",
        retired: asset.retired === true,
      },
    ];
  });
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function structural(input: {
  id: string;
  tag: string;
  name: string;
  area: Area;
  system: string;
  parentId: string | null;
  level: AssetLevel;
}): Asset {
  return {
    id: input.id,
    tag: input.tag,
    name: input.name,
    area: input.area,
    system: input.system,
    criticality: input.level === "site" || input.level === "area" ? "A" : "B",
    status: "running",
    manufacturer: "",
    model: "",
    installed: "2001-01-01",
    designLifeYears: 50,
    condition: 80,
    runtimeHours: 0,
    replacementCost: 0,
    parentId: input.parentId,
    level: input.level,
    retired: false,
  };
}

/**
 * Place the flat River Works sample under site, area, and line nodes.
 * Machine ids stay the same so existing work orders and plans still match.
 */
export function nestSampleAssets(
  machines: Array<Omit<Asset, "parentId" | "level" | "retired">>,
): Asset[] {
  const site = structural({
    id: "site-rw",
    tag: "RW",
    name: "River Works",
    area: "Melt",
    system: "Plant",
    parentId: null,
    level: "site",
  });
  const areas = new Map<string, string>();
  const lines = new Map<string, string>();
  const nodes: Asset[] = [site];
  const placed: Asset[] = [];
  for (const machine of machines) {
    let areaId = areas.get(machine.area);
    if (!areaId) {
      areaId = `area-${slug(machine.area)}`;
      areas.set(machine.area, areaId);
      nodes.push(
        structural({
          id: areaId,
          tag: `RW-${machine.area.slice(0, 3).toUpperCase()}`,
          name: machine.area,
          area: machine.area,
          system: machine.area,
          parentId: site.id,
          level: "area",
        }),
      );
    }
    const lineKey = `${machine.area}|${machine.system}`;
    let lineId = lines.get(lineKey);
    if (!lineId) {
      lineId = `line-${slug(machine.system)}`;
      lines.set(lineKey, lineId);
      nodes.push(
        structural({
          id: lineId,
          tag: `RW-${slug(machine.system).slice(0, 10).toUpperCase()}`,
          name: machine.system,
          area: machine.area,
          system: machine.system,
          parentId: areaId,
          level: "line",
        }),
      );
    }
    placed.push({ ...machine, parentId: lineId, level: "machine", retired: false });
  }
  const furnace = placed.find((asset) => asset.id === "ef-01");
  const stand = placed.find((asset) => asset.id === "rm-03");
  const components: Asset[] = [];
  if (furnace) {
    components.push({
      ...furnace,
      id: "ef-01-arm",
      tag: "RW-EF-01-ARM",
      name: "Electrode arm",
      system: "Melt shop",
      criticality: "A",
      manufacturer: "SMS",
      model: "Arm",
      condition: 58,
      runtimeHours: 84210,
      replacementCost: 180_000,
      parentId: furnace.id,
      level: "component",
      retired: false,
    });
  }
  if (stand) {
    components.push({
      ...stand,
      id: "rm-03-chock",
      tag: "RW-RM-03-CHK",
      name: "Work-roll chock",
      system: "Hot mill",
      criticality: "A",
      manufacturer: "SMS",
      model: "Chock",
      condition: 41,
      runtimeHours: 121500,
      replacementCost: 95_000,
      parentId: stand.id,
      level: "component",
      retired: false,
    });
  }
  return [...nodes, ...placed, ...components];
}

export function blankAsset(parentId: string | null, level: AssetLevel): AssetInput {
  return {
    tag: "",
    name: "",
    area: "Melt",
    system: "",
    criticality: "B",
    status: "running",
    manufacturer: "",
    model: "",
    installed: new Date().toISOString().slice(0, 10),
    designLifeYears: 20,
    condition: 80,
    runtimeHours: 0,
    replacementCost: 0,
    parentId,
    level,
  };
}

export function childrenOf(assets: Asset[], id: string) {
  return assets.filter((asset) => asset.parentId === id);
}

export function parentWouldCycle(assets: Asset[], id: string, parentId: string | null) {
  if (!parentId) return false;
  if (parentId === id) return true;
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const seen = new Set<string>();
  let cursor: string | null = parentId;
  while (cursor) {
    if (cursor === id || seen.has(cursor)) return true;
    seen.add(cursor);
    const parent: string | null | undefined = byId.get(cursor)?.parentId;
    cursor = parent ? parent : null;
  }
  return false;
}

/** Root first, ending with the asset itself. Missing parents stop the chain. */
export function ancestorChain(assets: Asset[], id: string): Asset[] {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const chain: Asset[] = [];
  const seen = new Set<string>();
  let cursor: string | null = id;
  while (cursor && !seen.has(cursor)) {
    const asset = byId.get(cursor);
    if (!asset) break;
    seen.add(cursor);
    chain.push(asset);
    cursor = asset.parentId ?? null;
  }
  return chain.reverse();
}

export function subtreeIds(assets: Asset[], id: string, includeSelf = true) {
  const children = new Map<string, string[]>();
  for (const asset of assets) {
    if (!asset.parentId) continue;
    const list = children.get(asset.parentId) ?? [];
    list.push(asset.id);
    children.set(asset.parentId, list);
  }
  const out: string[] = [];
  const walk = (current: string) => {
    out.push(current);
    for (const child of children.get(current) ?? []) walk(child);
  };
  if (includeSelf) walk(id);
  else for (const child of children.get(id) ?? []) walk(child);
  return out;
}

export type TreeRow = { asset: Asset; depth: number; childCount: number };

export function flattenTree(assets: Asset[]): TreeRow[] {
  const byId = new Set(assets.map((asset) => asset.id));
  const children = new Map<string, Asset[]>();
  const roots: Asset[] = [];
  for (const asset of assets) {
    if (asset.parentId && byId.has(asset.parentId)) {
      const list = children.get(asset.parentId) ?? [];
      list.push(asset);
      children.set(asset.parentId, list);
    } else {
      roots.push(asset);
    }
  }
  const byTag = (a: Asset, b: Asset) => a.tag.localeCompare(b.tag);
  roots.sort(byTag);
  for (const list of children.values()) list.sort(byTag);
  const rows: TreeRow[] = [];
  const walk = (asset: Asset, depth: number) => {
    const kids = children.get(asset.id) ?? [];
    rows.push({ asset, depth, childCount: kids.length });
    for (const child of kids) walk(child, depth + 1);
  };
  for (const root of roots) walk(root, 0);
  return rows;
}

export type Rollup = {
  open: number;
  overdue: number;
  plans: number;
  plansOverdue: number;
  /** Share of plans that are not overdue. Null when the scope has no plans. */
  pmCompliance: number | null;
  partsCost: number;
  laborCost: number;
  workOrders: WorkOrder[];
  planList: PmPlan[];
};

export function rollup(
  assets: Asset[],
  id: string,
  workOrders: WorkOrder[],
  plans: PmPlan[],
  includeDescendants: boolean,
  today: string,
): Rollup {
  const ids = new Set(subtreeIds(assets, id, true));
  if (!includeDescendants) {
    ids.clear();
    ids.add(id);
  }
  const work = workOrders.filter((wo) => ids.has(wo.assetId));
  const planList = plans.filter((plan) => ids.has(plan.assetId));
  const openWork = work.filter((wo) => isOpenStatus(wo.status));
  const plansOverdue = planList.filter((plan) => plan.nextDue < today).length;
  const closed = work.filter((wo) => wo.status === "completed");
  return {
    open: openWork.length,
    overdue: openWork.filter((wo) => wo.dueAt < today).length,
    plans: planList.length,
    plansOverdue,
    pmCompliance: planList.length === 0 ? null : (planList.length - plansOverdue) / planList.length,
    partsCost: closed.reduce((sum, wo) => sum + wo.partsCost, 0),
    laborCost: closed.reduce((sum, wo) => sum + (woSpend(wo) - wo.partsCost), 0),
    workOrders: work,
    planList,
  };
}
