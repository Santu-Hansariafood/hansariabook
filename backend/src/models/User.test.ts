import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import User from "./User";
import { getAssignedEmployeeIds } from "../utils/hrEmployeeAccess";

test("stores HR employee assignments in the selected company's map entry", () => {
  const tenantId = new mongoose.Types.ObjectId();
  const employeeId = new mongoose.Types.ObjectId();
  const user = new User({
    tenantId,
    tenantIds: [tenantId],
    name: "HR User",
    email: "hr@example.com",
    password: "opaque-password",
    role: "hr",
    employeeAssignments: {
      [tenantId.toString()]: [employeeId],
    },
  });

  assert.deepEqual(
    getAssignedEmployeeIds(user, tenantId.toString()),
    [employeeId.toString()],
  );
  assert.deepEqual(getAssignedEmployeeIds(user, new mongoose.Types.ObjectId().toString()), []);
});
