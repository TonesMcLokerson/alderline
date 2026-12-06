import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can } from "./permissions.ts";
import { ensureMeters, forecastMeter, planDueDate, readingOrderError } from "./meters.ts";
import type { PmPlan } from "./types.ts";

describe("meter readings", () => {
  it("leaves an existing ledger's work in place and adds empty meter lists", () => {
    const existing = {
      assets: [{ id: "ef-01", tag: "RW-EF-01", name: "Arc furnace 1" }],
      workOrders: [{ id: "wo-1", title: "Keep me" }],
      plans: [{ id: "pm-1", title: "Calendar only", nextDue: "2026-06-01" }],
    };
    const next = ensureMeters(existing);
    assert.deepEqual(next.assets, existing.assets);
    assert.deepEqual(next.workOrders, existing.workOrders);
    assert.equal(next.plans[0]?.title, "Calendar only");
    assert.deepEqual(next.meters, []);
    assert.deepEqual(next.meterReadings, []);
    assert.deepEqual(
      ensureMeters({ ...existing, meters: [{ id: "m-1" }], meterReadings: [] }).meters,
      [{ id: "m-1" }],
    );
  });

  it("rejects a reading that goes backwards and accepts one that moves forward", () => {
    const history = [
      { id: "a", meterId: "m", value: 100, at: "2026-01-01", by: "Mara" },
      { id: "b", meterId: "m", value: 140, at: "2026-02-01", by: "Mara" },
    ];
    assert.match(readingOrderError(history, 90, "2026-02-02") ?? "", /backwards/);
    assert.match(readingOrderError(history, 200, "2026-01-15") ?? "", /later/);
    assert.equal(readingOrderError(history, 120, "2026-01-15"), null);
    assert.equal(readingOrderError(history, 140, "2026-02-02"), null);
  });

  it("forecasts the next due date from average daily usage", () => {
    const readings = [
      { id: "a", meterId: "m", value: 0, at: "2026-01-01", by: "Mara" },
      { id: "b", meterId: "m", value: 300, at: "2026-01-31", by: "Mara" },
    ];
    const forecast = forecastMeter(readings, 150, 300, "2026-01-31");
    assert.equal(forecast.nextValue, 450);
    assert.equal(forecast.perDay, 10);
    assert.equal(forecast.date, "2026-02-15");
    const plan = {
      id: "p",
      assetId: "a",
      title: "Lube",
      intervalDays: 30,
      lastDone: "2026-01-01",
      nextDue: "2026-03-01",
      trade: "Millwright",
      estimatedHours: 1,
      trigger: "first",
    } satisfies PmPlan;
    assert.equal(planDueDate(plan, "2026-02-15"), "2026-02-15");
    assert.equal(planDueDate({ ...plan, trigger: "calendar" }, "2026-02-15"), "2026-03-01");
    assert.equal(planDueDate({ ...plan, trigger: "meter" }, null), "2026-03-01");
  });

  it("lets technicians and planners record readings, and keeps storeroom and read-only out", () => {
    assert.equal(can("technician", "meter.read"), true);
    assert.equal(can("planner", "meter.read"), true);
    assert.equal(can("admin", "meter.read"), true);
    assert.equal(can("storeroom", "meter.read"), false);
    assert.equal(can("readonly", "meter.read"), false);
    assert.equal(can("technician", "asset.edit"), false);
  });
});
