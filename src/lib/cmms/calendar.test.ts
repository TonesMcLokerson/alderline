import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { plansDueBetween, weeklyTradeLoad } from "./calendar.ts";
import type { PmPlan } from "./types.ts";

function plan(partial: Partial<PmPlan> & Pick<PmPlan, "id" | "trade" | "nextDue">): PmPlan {
  return {
    assetId: "mill",
    title: partial.id,
    intervalDays: 30,
    lastDone: "2026-01-01",
    estimatedHours: 2,
    ...partial,
  };
}

describe("PM calendar", () => {
  it("keeps a calendar plan on its date and includes a meter forecast when that is sooner", () => {
    const plans = [
      plan({ id: "cal", trade: "Millwright", nextDue: "2026-06-10" }),
      plan({
        id: "meter",
        trade: "Electrician",
        nextDue: "2026-08-01",
        trigger: "first",
        meterId: "m",
        meterInterval: 10,
        lastMeter: 0,
        estimatedHours: 4,
      }),
    ];
    const readings = [
      { id: "a", meterId: "m", value: 0, at: "2026-06-01", by: "Mara" },
      { id: "b", meterId: "m", value: 10, at: "2026-06-02", by: "Mara" },
    ];
    const rows = plansDueBetween(plans, [], readings, "2026-06-01", "2026-06-30", "2026-06-02", "", "");
    assert.deepEqual(
      rows.map((row) => row.plan.id),
      ["meter", "cal"],
    );
    const load = weeklyTradeLoad(rows, "2026-06-01");
    assert.equal(load.find((row) => row.trade === "Electrician")?.hours, 4);
    assert.equal(plansDueBetween(plans, [], readings, "2026-06-01", "2026-06-30", "2026-06-02", "Millwright", "").length, 1);
  });
});
