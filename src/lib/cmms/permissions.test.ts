import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, canTouchAssignee, isLockedOut } from "./permissions.ts";

describe("plant roles", () => {
  it("lets a planner issue a purchase order and keeps a technician out", () => {
    assert.equal(can("planner", "po.plan"), true);
    assert.equal(can("technician", "po.plan"), false);
    assert.equal(can("technician", "users"), false);
    assert.equal(can("storeroom", "po.receive"), true);
    assert.equal(can("readonly", "work.create"), false);
    assert.equal(can("admin", "restore"), true);
    assert.equal(can("admin", "asset.edit"), true);
    assert.equal(can("planner", "asset.edit"), true);
    assert.equal(can("technician", "asset.edit"), false);
    assert.equal(can("storeroom", "asset.edit"), false);
    assert.equal(can("readonly", "asset.edit"), false);
    assert.equal(can("admin", "codes.edit"), true);
    assert.equal(can("planner", "codes.edit"), true);
    assert.equal(can("technician", "codes.edit"), false);
    assert.equal(can("storeroom", "codes.edit"), false);
    assert.equal(can("readonly", "codes.edit"), false);
  });

  it("lets a technician change only orders assigned to them", () => {
    assert.equal(canTouchAssignee("technician", "Mara Ellison", "Mara Ellison"), true);
    assert.equal(canTouchAssignee("technician", "Devon Cho", "Mara Ellison"), false);
    assert.equal(canTouchAssignee("planner", "Devon Cho", "Mara Ellison"), true);
  });

  it("locks sign-in after eight recent failures", () => {
    assert.equal(isLockedOut(7), false);
    assert.equal(isLockedOut(8), true);
  });
});
