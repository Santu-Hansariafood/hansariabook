import assert from "node:assert/strict";
import test from "node:test";
import { hasEmployeeCapacity } from "./employeeCountService";

test("allows employee additions only while below the configured limit", () => {
  assert.equal(hasEmployeeCapacity(2, 3), true);
  assert.equal(hasEmployeeCapacity(3, 3), false);
  assert.equal(hasEmployeeCapacity(4, 3), false);
});

test("keeps legacy tenants without a limit unrestricted", () => {
  assert.equal(hasEmployeeCapacity(100, null), true);
  assert.equal(hasEmployeeCapacity(100, undefined), true);
});
