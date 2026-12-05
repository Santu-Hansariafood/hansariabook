import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePaidAttendanceDays,
  calculatePayrollAmounts,
} from "./payrollService";

test("shows employer PF separately without reducing in-hand pay", () => {
  const amounts = calculatePayrollAmounts(
    {
      grossSalary: 30000,
      basicSalary: 15000,
      hra: 6000,
      conveyance: 1000,
      specialAllowance: 8000,
      pfDeduction: 1800,
      employerPfContribution: 1800,
      esiDeduction: 500,
      ptDeduction: 200,
    },
    15,
    30,
  );

  assert.equal(amounts.grossSalary, 15000);
  assert.equal(amounts.totalDeductions, 2500);
  assert.equal(amounts.netSalary, 12500);
  assert.equal(amounts.employerContributions.pf, 900);
});

test("the first two monthly half-days are paid in full and later ones at half pay", () => {
  assert.equal(calculatePaidAttendanceDays(10, 2, 2), 14);
  assert.equal(calculatePaidAttendanceDays(10, 2, 3), 14.5);
});

