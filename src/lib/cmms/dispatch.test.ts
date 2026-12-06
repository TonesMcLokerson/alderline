import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assignWorkOrder } from "./mutate.ts";
import { backlog, openFor } from "./dispatch.ts";
import { can } from "./permissions.ts";
import { seed } from "./seed.ts";

describe("shift dispatch", () => {
  it("keeps the rest of an order when only the assignee changes", () => {
    const data = seed();
    const wo = data.workOrders[0];
    const next = assignWorkOrder(data, wo.id, "Devon Cho");
    const updated = next.data.workOrders.find((item) => item.id === wo.id);
    assert.equal(next.error, null);
    assert.equal(updated?.assignee, "Devon Cho");
    assert.equal(updated?.title, wo.title);
    assert.equal(updated?.assetId, wo.assetId);
    assert.equal(next.data.assets.length, data.assets.length);
    assert.equal(next.data.workOrders.length, data.workOrders.length);
  });

  it("counts a technician's open work and leaves named people out of the backlog", () => {
    const technicians = [
      { id: "t1", name: "Mara Ellison", trade: "Millwright", shift: "Days" },
      { id: "t2", name: "Devon Cho", trade: "Electrician", shift: "Days" },
    ];
    const work = [
      { id: "a", assignee: "Mara Ellison", status: "open", priority: "low", dueAt: "2026-06-02" },
      { id: "b", assignee: "Mara Ellison", status: "in_progress", priority: "high", dueAt: "2026-06-01" },
      { id: "c", assignee: "Unassigned", status: "open", priority: "emergency", dueAt: "2026-06-01" },
      { id: "d", assignee: "Devon Cho", status: "completed", priority: "high", dueAt: "2026-06-01" },
    ] as never;
    assert.equal(openFor(work, "Mara Ellison").length, 2);
    assert.deepEqual(
      backlog(work, technicians).map((wo) => wo.id),
      ["c"],
    );
    assert.equal(can("planner", "work.assign"), true);
    assert.equal(can("technician", "work.assign"), false);
  });
});
