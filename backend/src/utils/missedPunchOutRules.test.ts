import assert from "node:assert/strict";
import test from "node:test";
import {
  getIndiaAttendanceMonthKey,
  getMissedPunchOutAction,
  getMissedPunchOutCutoff,
} from "./missedPunchOutRules";

test("missed punch-out cutoff includes shift grace and handles overnight shifts", () => {
  const cutoff = getMissedPunchOutCutoff(
    new Date("2026-12-07T00:00:00.000Z"),
    { startTime: "22:00", endTime: "06:00", gracePeriodMinutes: 15 },
  );
  assert.equal(cutoff.toISOString(), "2026-12-08T00:45:00.000Z");
});

test("only the first and third missed punch-outs trigger email actions", () => {
  assert.equal(getMissedPunchOutAction(1), "FIRST_WARNING");
  assert.equal(getMissedPunchOutAction(2), "NO_NOTICE");
  assert.equal(getMissedPunchOutAction(3), "ABSENT_AND_DEDUCT");
  assert.equal(getMissedPunchOutAction(4), "ABSENT_AND_DEDUCT");
});

test("missed punch-out month keys use India calendar dates", () => {
  assert.equal(
    getIndiaAttendanceMonthKey(new Date("2026-12-31T20:00:00.000Z")),
    "2027-01",
  );
});
