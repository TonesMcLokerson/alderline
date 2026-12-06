import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Asset, PurchaseOrder, WorkOrder } from "./types.ts";
import { SHOP_RATE } from "./types.ts";
import {
  badActors,
  closedInScope,
  costByChild,
  costByMonth,
  mtbfHours,
  mttrHours,
  pmRatio,
  vendorSpend,
} from "./reports.ts";

function asset(id: string, parentId: string | null): Asset {
  return {
    id,
    tag: id.toUpperCase(),
    name: id,
    area: "Roll",
    system: "Hot mill",
    criticality: "A",
    status: "running",
    manufacturer: "",
    model: "",
    installed: "2015-01-01",
    designLifeYears: 20,
    condition: 80,
    runtimeHours: 0,
    replacementCost: 0,
    parentId,
    level: parentId ? "machine" : "line",
  };
}

function order(
  partial: Partial<WorkOrder> & Pick<WorkOrder, "id" | "assetId" | "type">,
): WorkOrder {
  return {
    number: partial.id,
    status: "completed",
    priority: "medium",
    title: partial.id,
    description: "",
    reportedBy: "Planner",
    assignee: "Mara Ellison",
    openedAt: "2026-01-01",
    dueAt: "2026-01-02",
    completedAt: "2026-01-02",
    laborHours: 0,
    downtimeHours: 0,
    partsCost: 0,
    notes: "",
    ...partial,
  };
}

const assets = [asset("line", null), asset("mill", "line"), asset("stand", "line")];

describe("failure and cost reports", () => {
  it("computes MTBF from the date range minus downtime, and MTTR as average downtime", () => {
    const failures = [
      order({
        id: "a",
        assetId: "mill",
        type: "corrective",
        downtimeHours: 4,
        completedAt: "2026-01-10",
      }),
      order({
        id: "b",
        assetId: "mill",
        type: "corrective",
        downtimeHours: 6,
        completedAt: "2026-01-20",
      }),
    ];
    const span = 31 * 24;
    assert.equal(mtbfHours(failures, "2026-01-01", "2026-01-31"), (span - 10) / 2);
    assert.equal(mttrHours(failures), 5);
    assert.equal(mtbfHours([], "2026-01-01", "2026-01-31"), null);
    assert.equal(
      mtbfHours([{ ...failures[0], downtimeHours: span }], "2026-01-01", "2026-01-31"),
      null,
    );
  });

  it("keeps closures outside the dates, and includes children of the chosen node", () => {
    const work = [
      order({ id: "in", assetId: "mill", type: "corrective", completedAt: "2026-02-10" }),
      order({ id: "child", assetId: "stand", type: "corrective", completedAt: "2026-02-12" }),
      order({ id: "old", assetId: "mill", type: "corrective", completedAt: "2025-12-01" }),
      order({
        id: "open",
        assetId: "mill",
        type: "corrective",
        status: "open",
        completedAt: undefined,
      }),
    ];
    const scoped = closedInScope(work, assets, {
      from: "2026-02-01",
      to: "2026-02-28",
      nodeId: "line",
      type: "all",
    });
    assert.deepEqual(scoped.map((wo) => wo.id).sort(), ["child", "in"]);
    const onlyMill = closedInScope(work, assets, {
      from: "2026-02-01",
      to: "2026-02-28",
      nodeId: "mill",
      type: "corrective",
    });
    assert.deepEqual(
      onlyMill.map((wo) => wo.id),
      ["in"],
    );
  });

  it("rolls parts and labor cost onto a parent and sums received purchase orders by vendor", () => {
    const work = [
      order({
        id: "mill-job",
        assetId: "mill",
        type: "corrective",
        completedAt: "2026-03-02",
        partsCost: 100,
        laborHours: 2,
      }),
      order({
        id: "stand-job",
        assetId: "stand",
        type: "preventive",
        completedAt: "2026-03-15",
        partsCost: 40,
        laborHours: 1,
      }),
      order({
        id: "later",
        assetId: "mill",
        type: "corrective",
        completedAt: "2026-04-02",
        partsCost: 999,
        laborHours: 9,
      }),
    ];
    const march = closedInScope(work, assets, {
      from: "2026-03-01",
      to: "2026-03-31",
      nodeId: null,
      type: "all",
    });
    const rolled = costByChild(assets, march, "line");
    const mill = rolled.find((row) => row.id === "mill");
    const stand = rolled.find((row) => row.id === "stand");
    assert.equal(mill?.parts, 100);
    assert.equal(mill?.labor, 2 * SHOP_RATE);
    assert.equal(stand?.total, 40 + SHOP_RATE);
    const months = costByMonth(march, "2026-03-01", "2026-04-30");
    assert.equal(months.find((row) => row.month === "2026-03")?.parts, 140);
    assert.equal(months.find((row) => row.month === "2026-04")?.total, 0);
    const actors = badActors(march, assets, "2026-03-01", "2026-03-31");
    assert.equal(actors[0]?.assetId, "mill");
    assert.equal(
      actors.some((row) => row.assetId === "stand"),
      false,
    );

    const orders: PurchaseOrder[] = [
      {
        id: "po-1",
        number: "PO-1",
        vendor: "Motion Industries",
        status: "received",
        createdAt: "2026-03-01",
        issuedAt: "2026-03-01",
        notes: "",
        lines: [{ id: "l", partId: "p", qtyOrdered: 2, qtyReceived: 2, unitCost: 10 }],
      },
      {
        id: "po-2",
        number: "PO-2",
        vendor: "Motion Industries",
        status: "closed",
        createdAt: "2026-03-10",
        issuedAt: "2026-03-10",
        notes: "",
        lines: [{ id: "l2", partId: "p", qtyOrdered: 1, qtyReceived: 1, unitCost: 5 }],
      },
      {
        id: "po-3",
        number: "PO-3",
        vendor: "Bridon",
        status: "draft",
        createdAt: "2026-03-10",
        notes: "",
        lines: [{ id: "l3", partId: "p", qtyOrdered: 1, qtyReceived: 0, unitCost: 100 }],
      },
    ];
    const vendors = vendorSpend(orders, "2026-03-01", "2026-03-31");
    assert.equal(vendors[0]?.vendor, "Motion Industries");
    assert.equal(vendors[0]?.total, 25);
    assert.equal(
      vendors.some((row) => row.vendor === "Bridon"),
      false,
    );
    const ratio = pmRatio(march);
    assert.equal(ratio.planned, 1);
    assert.equal(ratio.reactive, 1);
    assert.equal(ratio.ratio, 0.5);
  });
});
