import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { migrateAssets, parentWouldCycle, rollup } from "./hierarchy.ts";
import { deleteAsset, emptyLedger, moveAsset, retireAsset, saveAsset } from "./mutate.ts";
import { seed } from "./seed.ts";
import type { Asset, PmPlan, WorkOrder } from "./types.ts";
import { SHOP_RATE } from "./types.ts";

function asset(partial: Pick<Asset, "id" | "parentId" | "level"> & Partial<Asset>): Asset {
  return {
    tag: partial.id.toUpperCase(),
    name: partial.id,
    area: "Melt",
    system: "Shop",
    criticality: "B",
    status: "running",
    manufacturer: "",
    model: "",
    installed: "2015-01-01",
    designLifeYears: 20,
    condition: 80,
    runtimeHours: 0,
    replacementCost: 0,
    retired: false,
    ...partial,
  };
}

function order(
  partial: Pick<WorkOrder, "id" | "assetId" | "status" | "dueAt"> & Partial<WorkOrder>,
): WorkOrder {
  return {
    number: partial.id,
    type: "corrective",
    priority: "high",
    title: partial.id,
    description: "",
    reportedBy: "Planner",
    assignee: "Mara Ellison",
    openedAt: "2026-01-01",
    laborHours: 0,
    downtimeHours: 0,
    partsCost: 0,
    notes: "",
    ...partial,
  };
}

describe("asset hierarchy", () => {
  it("keeps a ledger that has no parents at the top level", () => {
    const [migrated] = migrateAssets([
      {
        id: "ef-01",
        tag: "RW-EF-01",
        name: "Arc furnace 1",
        area: "Melt",
        system: "Melt shop",
        criticality: "A",
        status: "running",
        manufacturer: "SMS",
        model: "EAF-80",
        installed: "2015-03-01",
        designLifeYears: 30,
        condition: 64,
        runtimeHours: 84210,
        replacementCost: 1,
      },
    ]);
    assert.equal(migrated?.parentId, null);
    assert.equal(migrated?.level, "machine");
    assert.equal(
      migrateAssets([migrated]).some((item) => item.parentId),
      false,
    );
  });

  it("nests the River Works sample without cycles or new machine ids", () => {
    const data = seed();
    const furnace = data.assets.find((item) => item.id === "ef-01");
    const site = data.assets.find((item) => item.level === "site");
    assert.ok(furnace?.parentId);
    assert.equal(data.assets.find((item) => item.id === furnace?.parentId)?.level, "line");
    assert.equal(site?.parentId, null);
    assert.equal(data.assets.find((item) => item.id === "ef-01-arm")?.parentId, "ef-01");
    for (const item of data.assets) {
      assert.equal(parentWouldCycle(data.assets, item.id, item.parentId ?? null), false);
    }
  });

  it("refuses a parent that sits inside the branch being moved", () => {
    let data = emptyLedger();
    data = saveAsset(data, {
      ...asset({ id: "site", parentId: null, level: "site" }),
      tag: "RW",
      name: "River Works",
      parentId: null,
      level: "site",
    }).data;
    data = saveAsset(data, {
      ...asset({ id: "line", parentId: "site", level: "line" }),
      tag: "LINE",
      name: "Melt shop",
      parentId: "site",
      level: "line",
    }).data;
    data = saveAsset(data, {
      ...asset({ id: "machine", parentId: "line", level: "machine" }),
      tag: "MACH",
      name: "Furnace",
      parentId: "line",
      level: "machine",
    }).data;
    const cycle = moveAsset(data, "site", "machine");
    assert.match(cycle.error ?? "", /own branch/);
    assert.equal(cycle.data.assets.find((item) => item.id === "site")?.parentId, null);
    const moved = moveAsset(data, "machine", "site");
    assert.equal(moved.error, null);
    assert.equal(moved.data.assets.find((item) => item.id === "machine")?.parentId, "site");
    assert.equal(moved.data.assets.find((item) => item.id === "line")?.parentId, "site");
  });

  it("rolls open work, overdue work, PM compliance, and cost up through descendants", () => {
    const assets = [
      asset({ id: "line", parentId: null, level: "line" }),
      asset({ id: "machine", parentId: "line", level: "machine" }),
      asset({ id: "part", parentId: "machine", level: "component" }),
    ];
    const today = "2026-06-01";
    const workOrders = [
      order({
        id: "open-late",
        assetId: "machine",
        status: "open",
        dueAt: "2026-05-01",
        partsCost: 10,
        laborHours: 2,
      }),
      order({ id: "open-soon", assetId: "part", status: "in_progress", dueAt: "2026-06-10" }),
      order({
        id: "closed",
        assetId: "machine",
        status: "completed",
        dueAt: "2026-04-01",
        partsCost: 100,
        laborHours: 4,
      }),
      order({
        id: "other",
        assetId: "elsewhere",
        status: "open",
        dueAt: "2026-01-01",
        partsCost: 999,
        laborHours: 9,
      }),
    ];
    const plans: PmPlan[] = [
      {
        id: "late",
        assetId: "machine",
        title: "Late",
        intervalDays: 7,
        lastDone: "2026-05-01",
        nextDue: "2026-05-20",
        trade: "Millwright",
        estimatedHours: 1,
      },
      {
        id: "ok",
        assetId: "part",
        title: "Ok",
        intervalDays: 7,
        lastDone: "2026-05-28",
        nextDue: "2026-06-10",
        trade: "Millwright",
        estimatedHours: 1,
      },
    ];
    const all = rollup(assets, "line", workOrders, plans, true, today);
    assert.equal(all.open, 2);
    assert.equal(all.overdue, 1);
    assert.equal(all.pmCompliance, 0.5);
    assert.equal(all.partsCost, 100);
    assert.equal(all.laborCost, 4 * SHOP_RATE);
    assert.equal(all.workOrders.length, 3);
    const only = rollup(assets, "machine", workOrders, plans, false, today);
    assert.equal(only.open, 1);
    assert.equal(only.plans, 1);
    assert.equal(
      only.workOrders.some((wo) => wo.assetId === "part"),
      false,
    );
  });

  it("blocks retiring or removing a parent that still has children", () => {
    let data = emptyLedger();
    data = saveAsset(data, {
      ...asset({ id: "line", parentId: null, level: "line" }),
      tag: "LINE",
      name: "Line",
      parentId: null,
      level: "line",
    }).data;
    data = saveAsset(data, {
      ...asset({ id: "machine", parentId: "line", level: "machine" }),
      tag: "MACH",
      name: "Machine",
      parentId: "line",
      level: "machine",
    }).data;
    assert.match(retireAsset(data, "line").error ?? "", /Move the assets/);
    assert.match(deleteAsset(data, "line").error ?? "", /Move the assets/);
    const leaf = retireAsset(data, "machine");
    assert.equal(leaf.error, null);
    assert.equal(leaf.data.assets.find((item) => item.id === "machine")?.retired, true);
  });
});
