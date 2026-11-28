import assert from "node:assert/strict";
import test from "node:test";
import { getIndiaCalendarDateParts, getIndiaShiftStart } from "./businessTime";

test("uses the India calendar date even before UTC midnight", () => {
  assert.deepEqual(
    getIndiaCalendarDateParts(new Date("2025-01-01T20:00:00.000Z")),
    { year: 2025, month: 1, day: 2 },
  );
});

test("converts an India shift start to its correct instant independent of server timezone", () => {
  const shiftStart = getIndiaShiftStart(
    new Date("2025-01-01T20:00:00.000Z"),
    "09:00",
  );
  assert.equal(shiftStart.toISOString(), "2025-01-02T03:30:00.000Z");
});
