import assert from "node:assert/strict";
import test from "node:test";
import { isAdminManagedTenant } from "./adminTenantAccess";
import {
  normalizeHrTenantIds,
  updateHrTenantAssignments,
} from "./hrTenantAssignments";

test("uses a legacy HR primary company when no membership list exists", () => {
  assert.deepEqual(normalizeHrTenantIds({ tenantId: "company-a" }), [
    "company-a",
  ]);
  assert.deepEqual(
    normalizeHrTenantIds({ tenantId: "company-a", tenantIds: [] }),
    ["company-a"],
  );
});

test("adds and removes explicit company memberships without losing the primary", () => {
  assert.deepEqual(
    updateHrTenantAssignments(
      { tenantId: "company-a", tenantIds: ["company-a"] },
      "company-b",
      true,
    ),
    { tenantId: "company-a", tenantIds: ["company-a", "company-b"] },
  );
  assert.deepEqual(
    updateHrTenantAssignments(
      {
        tenantId: "company-a",
        tenantIds: ["company-a", "company-b"],
      },
      "company-a",
      false,
    ),
    { tenantId: "company-b", tenantIds: ["company-b"] },
  );
});

test("does not allow removing an HR account's final company", () => {
  assert.equal(
    updateHrTenantAssignments(
      { tenantId: "company-a", tenantIds: ["company-a"] },
      "company-a",
      false,
    ),
    null,
  );
});

test("company admins can manage their primary company and companies they create", () => {
  const admin = { userId: "admin-a", tenantId: "company-a" };
  assert.equal(
    isAdminManagedTenant(admin, { _id: "company-a" }),
    true,
  );
  assert.equal(
    isAdminManagedTenant(admin, {
      _id: "company-b",
      createdBy: "admin-a",
    }),
    true,
  );
  assert.equal(
    isAdminManagedTenant(admin, {
      _id: "company-c",
      createdBy: "admin-b",
    }),
    false,
  );
});
