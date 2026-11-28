import assert from "node:assert/strict";
import test from "node:test";
import { requireEmployeeFacePunch } from "./attendancePermissions";

test("requires face verification for employee punch requests", () => {
  assert.throws(
    () => requireEmployeeFacePunch("employee"),
    (error: { statusCode?: number }) => error.statusCode === 403,
  );
});

test("allows admin and HR manual attendance workflows", () => {
  assert.doesNotThrow(() => requireEmployeeFacePunch("admin"));
  assert.doesNotThrow(() => requireEmployeeFacePunch("hr"));
});
