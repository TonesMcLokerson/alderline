import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureChecklists, itemFailed } from "./checklists.ts";
import { can } from "./permissions.ts";

describe("inspection checklists", () => {
  it("keeps existing work and adds empty checklist lists", () => {
    const existing = { workOrders: [{ id: "wo-1", title: "Keep" }], plans: [{ id: "pm" }] };
    const next = ensureChecklists(existing);
    assert.deepEqual(next.workOrders, existing.workOrders);
    assert.deepEqual(next.checklistTemplates, []);
    assert.deepEqual(next.checklistRuns, []);
  });

  it("fails a missed pass and a number outside its limits", () => {
    assert.equal(itemFailed({ id: "a", prompt: "Grease", kind: "passfail" }, { itemId: "a", pass: false }), true);
    assert.equal(itemFailed({ id: "a", prompt: "Grease", kind: "passfail" }, { itemId: "a", pass: true }), false);
    assert.equal(
      itemFailed({ id: "b", prompt: "Temp", kind: "number", min: 20, max: 80 }, { itemId: "b", number: 95 }),
      true,
    );
    assert.equal(
      itemFailed({ id: "b", prompt: "Temp", kind: "number", min: 20, max: 80 }, { itemId: "b", number: 60 }),
      false,
    );
    assert.equal(can("planner", "checklist.edit"), true);
    assert.equal(can("technician", "checklist.edit"), false);
    assert.equal(can("technician", "checklist.fill"), true);
    assert.equal(can("readonly", "checklist.fill"), false);
  });
});
