import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { availabilityRatio, ensureDowntime, mergedDowntimeHours, reconciledDowntime } from "./downtime.ts";
import { can } from "./permissions.ts";
import type { WorkOrder } from "./types.ts";

describe("downtime events", () => {
  it("keeps an existing ledger and adds an empty event list", () => {
    const existing = { assets: [{ id: "a", tag: "A" }], workOrders: [{ id: "wo-1" }] };
    const next = ensureDowntime(existing);
    assert.deepEqual(next.assets, existing.assets);
    assert.deepEqual(next.workOrders, existing.workOrders);
    assert.deepEqual(next.downtimeEvents, []);
  });

  it("merges overlapping hours and turns them into availability", () => {
    const events = [
      { start: "2026-06-01T00:00:00Z", end: "2026-06-01T06:00:00Z" },
      { start: "2026-06-01T04:00:00Z", end: "2026-06-01T10:00:00Z" },
    ];
    assert.equal(mergedDowntimeHours(events, "2026-06-01T00:00:00Z", "2026-06-02T00:00:00Z"), 10);
    assert.equal(availabilityRatio(events, "2026-06-01T00:00:00Z", "2026-06-02T00:00:00Z"), 14 / 24);
  });

  it("does not add work-order downtime when an event already links that order", () => {
    const events = [
      {
        id: "e1",
        assetId: "a",
        start: "2026-06-01T00:00:00Z",
        end: "2026-06-01T04:00:00Z",
        planned: false,
        reason: "Bearing",
        woId: "wo-linked",
      },
    ];
    const workOrders = [
      { id: "wo-linked", status: "completed", downtimeHours: 4, completedAt: "2026-06-01" },
      { id: "wo-free", status: "completed", downtimeHours: 3, completedAt: "2026-06-01" },
    ] as WorkOrder[];
    const result = reconciledDowntime(events, workOrders, "2026-06-01T00:00:00Z", "2026-06-02T00:00:00Z");
    assert.equal(result.eventHours, 4);
    assert.equal(result.woOnly, 3);
    assert.equal(result.total, 7);
    assert.equal(can("technician", "downtime.log"), true);
    assert.equal(can("readonly", "downtime.log"), false);
  });
});
