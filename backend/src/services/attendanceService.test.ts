import assert from "node:assert/strict";
import test from "node:test";
import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import PayrollRun from "../models/PayrollRun";
import Shift from "../models/Shift";
import Holiday from "../models/Holiday";
import { getIndiaBusinessDate } from "../utils/businessTime";
import {
  getAttendanceSummary,
  punchIn,
  punchOut,
} from "./attendanceService";

const employee = { _id: "employee-id", shiftId: null };

test("face punch-in immediately marks attendance present", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T10:00:00Z") });
  t.mock.method(PayrollRun, "exists", async () => null);
  t.mock.method(Holiday, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  t.mock.method(Employee, "findOne", async () => employee);
  t.mock.method(AttendanceRecord, "findOne", async () => null);
  t.mock.method(Shift, "findOne", async () => null);
  t.mock.method(AttendanceRecord, "create", async (data) => data);

  const record = await punchIn("tenant-id", "employee-id", undefined, "face");

  assert.equal(record.status, "PRESENT");
  assert.equal(record.punchInSource, "face");
});

test("non-face punch-in remains in progress", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T10:00:00Z") });
  t.mock.method(PayrollRun, "exists", async () => null);
  t.mock.method(Holiday, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  t.mock.method(Employee, "findOne", async () => employee);
  t.mock.method(AttendanceRecord, "findOne", async () => null);
  t.mock.method(Shift, "findOne", async () => null);
  t.mock.method(AttendanceRecord, "create", async (data) => data);

  const record = await punchIn(
    "tenant-id",
    "employee-id",
    undefined,
    "manual",
  );

  assert.equal(record.status, "IN_PROGRESS");
  assert.equal(record.stationApprovalStatus, "PENDING");
});

test("punch-in is rejected for a payroll-locked month", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T10:00:00Z") });
  t.mock.method(Holiday, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  t.mock.method(PayrollRun, "exists", async () => ({ _id: "payroll-run" }));
  t.mock.method(Employee, "findOne", async () => employee);

  await assert.rejects(
    punchIn("tenant-id", "employee-id", undefined, "mobile"),
    (error: { statusCode?: number; message?: string }) =>
      error.statusCode === 409 &&
      error.message ===
        "Punches cannot be changed while a payroll run exists for this month",
  );
});

test("face punch-out remains present even when under four hours", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T10:00:00Z") });
  t.mock.method(PayrollRun, "exists", async () => null);
  t.mock.method(Holiday, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  const record = {
    date: getIndiaBusinessDate(),
    punchInTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
    status: "PRESENT",
    lateMinutes: 0,
    save: async () => undefined,
  };
  t.mock.method(AttendanceRecord, "findOne", async () => record);
  t.mock.method(Employee, "findOne", async () => employee);
  t.mock.method(Shift, "findOne", async () => null);

  const result = await punchOut("tenant-id", "employee-id", undefined, "face");

  assert.equal(result.status, "PRESENT");
  assert.equal(result.punchOutSource, "face");
});

test("non-face punch-out retains the short-shift half-day rule", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-07T10:00:00Z") });
  t.mock.method(PayrollRun, "exists", async () => null);
  t.mock.method(Holiday, "findOne", () => ({
    select: () => ({ lean: async () => null }),
  }));
  const record = {
    date: getIndiaBusinessDate(),
    punchInTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
    status: "IN_PROGRESS",
    lateMinutes: 0,
    save: async () => undefined,
  };
  t.mock.method(AttendanceRecord, "findOne", async () => record);
  t.mock.method(Employee, "findOne", async () => employee);
  t.mock.method(Shift, "findOne", async () => null);

  const result = await punchOut(
    "tenant-id",
    "employee-id",
    undefined,
    "manual",
  );

  assert.equal(result.status, "HALF_DAY");
  assert.equal(result.stationApprovalStatus, "PENDING");
});

test("summary counts a face punch-in as present before punch-out", async (t) => {
  const employeeQuery = {
    select: () => employeeQuery,
    lean: async () => [{ _id: "employee-id" }],
  };
  const recordQuery = {
    select: () => recordQuery,
    lean: async () => [
      {
        employeeId: "employee-id",
        punchInTime: new Date(),
        status: "PRESENT",
        lateMinutes: 0,
      },
    ],
  };
  t.mock.method(Employee, "countDocuments", async () => 1);
  t.mock.method(Employee, "find", () => employeeQuery);
  t.mock.method(AttendanceRecord, "find", () => recordQuery);

  const summary = await getAttendanceSummary("tenant-id", undefined, undefined);

  assert.equal(summary.present, 1);
  assert.equal(summary.absent, 0);
});
