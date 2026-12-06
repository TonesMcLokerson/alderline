import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureCapital, upsertNote, watchReasons } from "./capital.ts";
import { can } from "./permissions.ts";
import type { Asset, WorkOrder } from "./types.ts";

function asset(partial: Partial<Asset> = {}): Asset {
  return {
    id: "a",
    tag: "RW-A",
    name: "Pump",
    area: "Utilities",
    system: "Water",
    criticality: "B",
    status: "running",
    manufacturer: "",
    model: "",
    installed: "2024-01-01",
    designLifeYears: 20,
    condition: 90,
    runtimeHours: 10,
    replacementCost: 1000,
    ...partial,
  };
}

describe("capital watchlist", () => {
  it("keeps an existing asset and adds an empty note list", () => {
    const existing = { assets: [asset()], workOrders: [{ id: "wo-1", title: "Keep" }] };
    const next = ensureCapital(existing);
    assert.equal(next.assets[0]?.tag, "RW-A");
    assert.deepEqual(next.workOrders, existing.workOrders);
    assert.deepEqual(next.capitalNotes, []);
  });

  it("flags age, repair cost, failures, and poor availability without touching a healthy asset", () => {
    const healthy = watchReasons(asset(), [], [], "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z", "2026-06-01");
    assert.deepEqual(healthy.reasons, []);
    const worn = watchReasons(
      asset({ installed: "1990-01-01", condition: 30, replacementCost: 100 }),
      [
        { id: "1", assetId: "a", type: "corrective", status: "completed", partsCost: 80, laborHours: 0 },
        { id: "2", assetId: "a", type: "corrective", status: "completed", partsCost: 0, laborHours: 0 },
        { id: "3", assetId: "a", type: "corrective", status: "completed", partsCost: 0, laborHours: 0 },
      ] as WorkOrder[],
      [{ id: "e", assetId: "a", start: "2026-01-01T00:00:00Z", end: "2026-01-20T00:00:00Z", planned: false, reason: "Down" }],
      "2026-01-01T00:00:00Z",
      "2026-02-01T00:00:00Z",
      "2026-06-01",
    );
    assert.ok(worn.reasons.length >= 2);
    const notes = upsertNote([], "a", "Plan the outage", 2028);
    assert.equal(notes[0]?.targetYear, 2028);
    assert.equal(upsertNote(notes, "a", "Plan the outage", 2029)[0]?.targetYear, 2029);
    assert.equal(can("planner", "asset.edit"), true);
    assert.equal(can("technician", "asset.edit"), false);
  });
});
