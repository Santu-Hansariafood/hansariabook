import assert from "node:assert/strict";
import test from "node:test";
import {
  hasOverlappingOvertimeEntries,
  normalizeOvertimeEntries,
} from "./overtimeTimesheetValidation";

test("normalizes multiple same-day entries and calculates their duration", () => {
  const entries = normalizeOvertimeEntries([
    {
      startTime: "18:00",
      endTime: "19:30",
      description: "  Close daily register  ",
    },
    {
      startTime: "20:00",
      endTime: "20:45",
      description: "Prepare next-day dispatch",
    },
  ]);

  assert.deepEqual(
    entries.map((entry) => entry.minutes),
    [90, 45],
  );
  assert.equal(entries[0].description, "Close daily register");
});

test("rejects invalid and backdated-style overnight ranges", () => {
  assert.throws(() =>
    normalizeOvertimeEntries([
      { startTime: "23:30", endTime: "00:30", description: "Late task" },
    ]),
  );
  assert.throws(() =>
    normalizeOvertimeEntries([
      { startTime: "24:00", endTime: "24:30", description: "Invalid time" },
    ]),
  );
});

test("detects nested overlaps while allowing adjacent entries", () => {
  const entries = [
    ...normalizeOvertimeEntries([
      { startTime: "09:00", endTime: "12:00", description: "Primary task" },
    ]),
    ...normalizeOvertimeEntries([
      { startTime: "10:00", endTime: "11:00", description: "Nested task" },
    ]),
    ...normalizeOvertimeEntries([
      { startTime: "11:30", endTime: "13:00", description: "Follow-up task" },
    ]),
  ];
  assert.equal(hasOverlappingOvertimeEntries(entries), true);

  const adjacent = normalizeOvertimeEntries([
    { startTime: "09:00", endTime: "10:00", description: "First task" },
    { startTime: "10:00", endTime: "11:00", description: "Second task" },
  ]);
  assert.equal(hasOverlappingOvertimeEntries(adjacent), false);
});
