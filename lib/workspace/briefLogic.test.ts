import assert from "node:assert/strict";
import test from "node:test";
import { getUnresolvedRequirements, stepUnresolvedRequirement } from "./briefLogic.ts";

const requirements = [
  { id: "missing-10", req_key: "R10", scope_outcome: "active", category: "missing" },
  { id: "unclear-4", req_key: "R4", scope_outcome: "active", category: "unclear" },
  { id: "excluded-1", req_key: "R1", scope_outcome: "not_required", category: "unclear" },
  { id: "missing-2", req_key: "R2", scope_outcome: "active", category: "missing" },
  { id: "confirmed-3", req_key: "R3", scope_outcome: "active", category: "confirmed" },
  { id: "unclear-1", req_key: "R1", scope_outcome: "active", category: "unclear" },
] as const;

test("orders active unresolved items by category, then numeric requirement key", () => {
  assert.deepEqual(
    getUnresolvedRequirements(requirements).map((item) => item.id),
    ["unclear-1", "unclear-4", "missing-2", "missing-10"]
  );
});

test("steps forward and backward, wrapping and starting at the appropriate end", () => {
  const items = getUnresolvedRequirements(requirements);
  assert.equal(stepUnresolvedRequirement(items, null, 1), "unclear-1");
  assert.equal(stepUnresolvedRequirement(items, null, -1), "missing-10");
  assert.equal(stepUnresolvedRequirement(items, "missing-10", 1), "unclear-1");
  assert.equal(stepUnresolvedRequirement(items, "unclear-1", -1), "missing-10");
  assert.equal(stepUnresolvedRequirement(items, "unclear-1", 1), "unclear-4");
});

test("returns no selection when there are no unresolved requirements", () => {
  assert.equal(stepUnresolvedRequirement([], null, 1), null);
});
