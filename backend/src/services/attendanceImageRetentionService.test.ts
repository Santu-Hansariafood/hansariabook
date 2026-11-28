import assert from "node:assert/strict";
import test from "node:test";
import { getAttendanceFaceImageRetentionCutoff } from "./attendanceImageRetentionService";

test("sets the attendance face image retention cutoff to 90 days", () => {
  const now = new Date("2026-11-27T00:00:00.000Z");
  assert.equal(
    getAttendanceFaceImageRetentionCutoff(now).getTime(),
    now.getTime() - 90 * 24 * 60 * 60 * 1000,
  );
});
