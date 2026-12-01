import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import AttendanceRecord from "./AttendanceRecord";

const createAttendanceRecord = (overrides = {}) =>
  new AttendanceRecord({
    tenantId: new mongoose.Types.ObjectId(),
    employeeId: new mongoose.Types.ObjectId(),
    date: new Date(),
    status: "IN_PROGRESS",
    ...overrides,
  });

test("accepts selfie punches pending admin review", async () => {
  const record = createAttendanceRecord({
    punchInTime: new Date(),
    punchInSource: "selfie",
    punchInSelfieReviewStatus: "PENDING",
  });

  await record.validate();
});

test("defaults selfie review statuses to not required", async () => {
  const record = createAttendanceRecord();

  assert.equal(record.punchInSelfieReviewStatus, "NOT_REQUIRED");
  assert.equal(record.punchOutSelfieReviewStatus, "NOT_REQUIRED");
  assert.equal(record.stationApprovalStatus, "NOT_REQUIRED");
  await record.validate();
});

test("accepts station attendance pending approval", async () => {
  const record = createAttendanceRecord({
    punchInTime: new Date(),
    punchInSource: "manual",
    stationApprovalStatus: "PENDING",
  });

  await record.validate();
});
