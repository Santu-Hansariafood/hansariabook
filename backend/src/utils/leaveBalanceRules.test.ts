import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCarryForwardDays,
  calculateLeaveRemaining,
  normalizeCarryForwardSettings,
  requireSufficientLeaveBalance,
} from "./leaveBalanceRules";

test("validates carry-forward policy settings", () => {
  assert.deepEqual(normalizeCarryForwardSettings(undefined, undefined), {
    carryForwardEnabled: false,
    maxCarryForwardDays: 0,
  });
  assert.deepEqual(normalizeCarryForwardSettings(true, 5), {
    carryForwardEnabled: true,
    maxCarryForwardDays: 5,
  });
  assert.throws(() => normalizeCarryForwardSettings(true, 0), {
    statusCode: 400,
  });
  assert.throws(() => normalizeCarryForwardSettings(false, 366), {
    statusCode: 400,
  });
  assert.throws(() => normalizeCarryForwardSettings("yes", 5), {
    statusCode: 400,
  });
});

test("caps carry-forward to the prior unused balance and configured maximum", () => {
  assert.equal(calculateCarryForwardDays(8, true, 5), 5);
  assert.equal(calculateCarryForwardDays(3, true, 5), 3);
  assert.equal(calculateCarryForwardDays(8, false, 5), 0);
  assert.equal(calculateCarryForwardDays(-2, true, 5), 0);
});

test("calculates remaining leave from annual grant, carry-forward, and usage", () => {
  assert.equal(calculateLeaveRemaining(12, 4, 7), 9);
});

test("requires an assigned balance with enough remaining days", () => {
  assert.throws(() => requireSufficientLeaveBalance(null, 1), {
    statusCode: 400,
    message: "Annual leave has not been assigned for this year and leave type",
  });
  assert.throws(() => requireSufficientLeaveBalance({ remaining: 2 }, 3), {
    statusCode: 400,
    message: "Insufficient leave balance for the requested days",
  });
  assert.deepEqual(requireSufficientLeaveBalance({ remaining: 2 }, 2), {
    remaining: 2,
  });
});
