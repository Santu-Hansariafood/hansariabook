import assert from "node:assert/strict";
import test from "node:test";
import {
  assertEmployeeAccess,
  canAccessEmployee,
  employeeAssignmentFilter,
  getAssignedEmployeeIds,
} from "./hrEmployeeAccess";

test("reads assignments scoped to the active company from map and plain data", () => {
  assert.deepEqual(
    getAssignedEmployeeIds(
      {
        role: "hr",
        employeeAssignments: new Map([
          ["company-a", ["employee-a", "employee-b"]],
          ["company-b", ["employee-c"]],
        ]),
      },
      "company-a",
    ),
    ["employee-a", "employee-b"],
  );
  assert.deepEqual(
    getAssignedEmployeeIds(
      { role: "hr", employeeAssignments: { "company-b": ["employee-c"] } },
      "company-a",
    ),
    [],
  );
});

test("restricts HR queries and direct employee checks to assigned employees", () => {
  const hr = { role: "hr", employeeIds: ["employee-a"] };
  assert.deepEqual(employeeAssignmentFilter(hr), {
    employeeId: { $in: ["employee-a"] },
  });
  assert.deepEqual(employeeAssignmentFilter({ role: "hr" }, "_id"), {
    _id: { $in: [] },
  });
  assert.equal(canAccessEmployee(hr, "employee-a"), true);
  assert.equal(canAccessEmployee(hr, "employee-b"), false);
  assert.throws(
    () => assertEmployeeAccess(hr, "employee-b"),
    (error: unknown) =>
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      error.statusCode === 404,
  );
  assert.doesNotThrow(() =>
    assertEmployeeAccess({ role: "admin", employeeIds: [] }, "employee-b"),
  );
});
