import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLowStock,
  lowPartsForVendor,
  qtyOnOrder,
  reorderBuyQty,
  statusAfterReceive,
} from "./inventory.ts";
import type { Part, PurchaseOrder } from "./types.ts";

function part(overrides: Partial<Part> = {}): Part {
  return {
    id: "p-1",
    number: "BRG-1",
    description: "Bearing",
    manufacturer: "SKF",
    vendor: "Motion Industries",
    bin: "A-1",
    unitCost: 100,
    onHand: 0,
    minQty: 1,
    reorderQty: 2,
    assetIds: [],
    ...overrides,
  };
}

describe("storeroom rules", () => {
  it("flags a bin at the reorder point as low, and a bin above it as healthy", () => {
    assert.equal(isLowStock(part({ onHand: 1, minQty: 1 })), true);
    assert.equal(isLowStock(part({ onHand: 2, minQty: 1 })), false);
  });

  it("buys at least the reorder quantity, and more when the deficit is larger", () => {
    assert.equal(reorderBuyQty(part({ onHand: 0, minQty: 1, reorderQty: 2 })), 2);
    assert.equal(reorderBuyQty(part({ onHand: 0, minQty: 5, reorderQty: 2 })), 5);
  });

  it("moves a purchase order from issued to partial to received", () => {
    const line = { id: "l", partId: "p-1", qtyOrdered: 2, qtyReceived: 0, unitCost: 10 };
    assert.equal(statusAfterReceive([line]), "issued");
    assert.equal(statusAfterReceive([{ ...line, qtyReceived: 1 }]), "partial");
    assert.equal(statusAfterReceive([{ ...line, qtyReceived: 2 }]), "received");
  });

  it("ignores parts already on an open order when drafting for a vendor", () => {
    const parts = [
      part({ id: "a", vendor: "Motion Industries" }),
      part({ id: "b", vendor: "Motion Industries", onHand: 0, minQty: 1 }),
      part({ id: "c", vendor: "Bridon" }),
    ];
    const found = lowPartsForVendor(parts, "motion industries", new Set(["a"]));
    assert.deepEqual(
      found.map((item) => item.id),
      ["b"],
    );
    const bridon = lowPartsForVendor(parts, "Bridon");
    assert.deepEqual(
      bridon.map((item) => item.id),
      ["c"],
    );
  });

  it("counts quantity still open on draft, issued, and partial orders", () => {
    const orders: PurchaseOrder[] = [
      {
        id: "po-1",
        number: "PO-1",
        vendor: "Motion Industries",
        status: "partial",
        createdAt: "2026-01-01",
        notes: "",
        lines: [{ id: "l", partId: "p-1", qtyOrdered: 4, qtyReceived: 1, unitCost: 10 }],
      },
      {
        id: "po-2",
        number: "PO-2",
        vendor: "Motion Industries",
        status: "closed",
        createdAt: "2026-01-01",
        notes: "",
        lines: [{ id: "l2", partId: "p-1", qtyOrdered: 9, qtyReceived: 9, unitCost: 10 }],
      },
    ];
    assert.equal(qtyOnOrder("p-1", orders), 3);
  });
});
