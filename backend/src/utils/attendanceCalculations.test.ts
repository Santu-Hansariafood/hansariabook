import assert from "node:assert/strict";
import test from "node:test";
import { calculateEarlyArrivalOvertimeMinutes } from "./attendanceCalculations";
import { getIndiaShiftStart } from "./businessTime";

const attendanceDate = new Date("2026-03-20T00:00:00.000Z");

test("early arrival before the assigned shift start earns overtime", () => {
  const punchIn = getIndiaShiftStart(attendanceDate, "08:30");

  assert.equal(
    calculateEarlyArrivalOvertimeMinutes(punchIn, attendanceDate, "09:00"),
    30,
  );
});

test("arrival at or after the assigned shift start earns no overtime", () => {
  assert.equal(
    calculateEarlyArrivalOvertimeMinutes(
      getIndiaShiftStart(attendanceDate, "09:00"),
      attendanceDate,
      "09:00",
    ),
    0,
  );
  assert.equal(
    calculateEarlyArrivalOvertimeMinutes(
      getIndiaShiftStart(attendanceDate, "09:15"),
      attendanceDate,
      "09:00",
    ),
    0,
  );
});
