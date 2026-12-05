import assert from "node:assert/strict";
import test from "node:test";
import {
  allocateMonthlySaturdayOvertime,
  calculateEarlyArrivalOvertimeMinutes,
  calculateSaturdayOvertimeMinutes,
} from "./attendanceCalculations";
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

test("Saturday overtime requires early arrival and time worked after shift end", () => {
  const saturday = new Date("2026-03-21T00:00:00.000Z");
  const punchIn = getIndiaShiftStart(saturday, "08:45");

  assert.equal(
    calculateSaturdayOvertimeMinutes(
      punchIn,
      getIndiaShiftStart(saturday, "19:30"),
      saturday,
      "09:00",
      "18:00",
    ),
    90,
  );
  assert.equal(
    calculateSaturdayOvertimeMinutes(
      getIndiaShiftStart(saturday, "09:00"),
      getIndiaShiftStart(saturday, "20:00"),
      saturday,
      "09:00",
      "18:00",
    ),
    0,
  );
  assert.equal(
    calculateSaturdayOvertimeMinutes(
      punchIn,
      getIndiaShiftStart(saturday, "18:30"),
      saturday,
      "09:00",
      "18:00",
    ),
    30,
  );
});

test("monthly Saturday overtime pays only qualifying minutes beyond 90", () => {
  assert.equal(allocateMonthlySaturdayOvertime(60, 60), 30);
  assert.equal(allocateMonthlySaturdayOvertime(100, 20), 20);
  assert.equal(allocateMonthlySaturdayOvertime(0, 60), 0);
});
