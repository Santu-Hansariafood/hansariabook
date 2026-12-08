import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAttendanceEditFields,
  buildStationAttendanceFields,
  buildMonthlyAttendanceRows,
  readAbsentToPresentReason,
} from "./attendanceAdminRules";

test("only admins can correct absent attendance to present and must provide a reason", () => {
  assert.equal(
    readAbsentToPresentReason("ABSENT", "PRESENT", "admin", " Reviewed records "),
    "Reviewed records",
  );
  assert.throws(
    () => readAbsentToPresentReason("ABSENT", "PRESENT", "hr", "Reviewed"),
    (error: { statusCode?: number }) => error.statusCode === 403,
  );
  assert.throws(
    () => readAbsentToPresentReason("ABSENT", "PRESENT", "admin", "  "),
    (error: { statusCode?: number }) => error.statusCode === 400,
  );
  assert.equal(
    readAbsentToPresentReason("IN_PROGRESS", "PRESENT", "hr", ""),
    "",
  );
});

test("admin attendance edits calculate overtime and late minutes from the shift", () => {
  const fields = buildAttendanceEditFields(
    {
      punchInTime: "09:20",
      punchOutTime: "18:30",
      status: "LATE",
      fineAmount: "125.50",
    },
    new Date("2026-03-20T00:00:00.000Z"),
    {
      startTime: "09:00",
      endTime: "18:00",
      gracePeriodMinutes: 10,
      breakMinutes: 60,
    },
  );

  assert.equal(fields.lateMinutes, 10);
  assert.equal(fields.workingHours, 9.17);
  assert.equal(fields.overtimeMinutes, 0);
  assert.equal(fields.fineAmount, 125.5);
  assert.equal(fields.status, "LATE");
});

test("admin attendance edits calculate overtime only for arrivals before shift time", () => {
  const fields = buildAttendanceEditFields(
    {
      punchInTime: "08:30",
      punchOutTime: "18:00",
      status: "PRESENT",
      fineAmount: 0,
    },
    new Date("2026-03-20T00:00:00.000Z"),
    { startTime: "09:00", endTime: "18:00" },
  );
  assert.equal(fields.overtimeMinutes, 30);

  assert.throws(
    () =>
      buildAttendanceEditFields(
        {
          punchInTime: "18:00",
          punchOutTime: "09:00",
          status: "PRESENT",
          fineAmount: -1,
        },
        new Date("2026-03-20T00:00:00.000Z"),
      ),
    (error: { message?: string }) =>
      error.message === "Fine must be a non-negative amount",
  );
});

test("attendance edits use the fixed ten-minute late grace", () => {
  const date = new Date("2026-03-20T00:00:00.000Z");
  const exactlyWithinGrace = buildAttendanceEditFields(
    { punchInTime: "09:10", status: "PRESENT", fineAmount: 0 },
    date,
    { startTime: "09:00", gracePeriodMinutes: 45 },
  );
  const beyondGrace = buildAttendanceEditFields(
    { punchInTime: "09:11", status: "LATE", fineAmount: 0 },
    date,
    { startTime: "09:00", gracePeriodMinutes: 0 },
  );

  assert.equal(exactlyWithinGrace.lateMinutes, 0);
  assert.equal(beyondGrace.lateMinutes, 1);
});

test("station entries validate a punch-in and calculate status for the selected date", () => {
  const date = new Date("2026-03-20T00:00:00.000Z");
  const fields = buildStationAttendanceFields(
    { punchInTime: "08:30", punchOutTime: "18:00" },
    date,
    { startTime: "09:00", gracePeriodMinutes: 10 },
  );
  assert.equal(fields.status, "PRESENT");
  assert.equal(fields.overtimeMinutes, 30);
  assert.equal(fields.lateMinutes, 0);
  assert.equal(fields.workingHours, 9.5);

  const incomplete = buildStationAttendanceFields(
    { punchInTime: "09:30", punchOutTime: "" },
    date,
    { startTime: "09:00", gracePeriodMinutes: 10 },
  );
  assert.equal(incomplete.status, "IN_PROGRESS");
  assert.equal(incomplete.lateMinutes, 20);
});

test("monthly attendance rows include punch data, approved leave, and unmarked days", () => {
  const rows = buildMonthlyAttendanceRows(
    [
      {
        _id: "employee-1",
        name: "Alex Employee",
        employeeCode: "E-1",
        joiningDate: new Date("2026-03-01T00:00:00.000Z"),
      },
    ],
    [
      {
        employeeId: "employee-1",
        date: new Date("2026-03-02T00:00:00.000Z"),
        punchInTime: new Date("2026-03-02T03:30:00.000Z"),
        punchOutTime: new Date("2026-03-02T12:30:00.000Z"),
        status: "PRESENT",
        fineAmount: 20,
        overtimeMinutes: 30,
      },
    ],
    [
      {
        employeeId: "employee-1",
        startDate: new Date("2026-03-03T00:00:00.000Z"),
        endDate: new Date("2026-03-03T00:00:00.000Z"),
        leaveTypeId: { name: "Casual Leave" },
      },
    ],
    3,
    2026,
  );

  assert.equal(rows.length, 31);
  assert.equal(rows[1].fineAmount, 20);
  assert.equal(rows[1].overtimeMinutes, 30);
  assert.equal(rows[2].status, "LEAVE");
  assert.equal(rows[2].leave, "Casual Leave");
  assert.equal(rows[3].status, "UNMARKED");
});
