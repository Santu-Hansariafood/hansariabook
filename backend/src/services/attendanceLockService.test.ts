import assert from "node:assert/strict";
import test from "node:test";
import PayrollRun from "../models/PayrollRun";
import {
  assertAttendancePeriodIsEditable,
  isAttendancePeriodLocked,
} from "./attendanceLockService";

test("attendance lock checks the India calendar month", async (t) => {
  let filter;
  t.mock.method(PayrollRun, "exists", async (query) => {
    filter = query;
    return { _id: "payroll-run" };
  });

  const locked = await isAttendancePeriodLocked(
    "tenant-id",
    new Date("2026-03-31T20:00:00.000Z"),
  );

  assert.equal(locked, true);
  assert.deepEqual(filter, {
    tenantId: "tenant-id",
    month: 4,
    year: 2026,
    isActive: true,
  });
});

test("attendance writes fail explicitly when payroll exists", async (t) => {
  t.mock.method(PayrollRun, "exists", async () => ({ _id: "payroll-run" }));

  await assert.rejects(
    assertAttendancePeriodIsEditable(
      "tenant-id",
      new Date("2026-03-20T00:00:00.000Z"),
      "Punches",
    ),
    (error: { statusCode?: number; message?: string }) =>
      error.statusCode === 409 &&
      error.message ===
        "Punches cannot be changed while a payroll run exists for this month",
  );
});
