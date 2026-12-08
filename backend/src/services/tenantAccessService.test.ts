import assert from "node:assert/strict";
import test from "node:test";
import {
  getTenantAccessDenialMessage,
  isTenantAccessAllowed,
} from "./tenantAccessService";

const now = new Date("2026-06-01T00:00:00.000Z");

test("keeps legacy tenants without an entitlement active", () => {
  assert.equal(isTenantAccessAllowed({}, now), true);
});

test("blocks a new tenant until Super Admin configures access", () => {
  const tenant = { accessConfigured: false };

  assert.equal(isTenantAccessAllowed(tenant, now), false);
  assert.match(getTenantAccessDenialMessage(tenant, now), /waiting for Super Admin/);
});

test("blocks access at and after the expiry time", () => {
  const tenant = { accessConfigured: true, accessExpiresAt: now };

  assert.equal(isTenantAccessAllowed(tenant, now), false);
  assert.equal(
    getTenantAccessDenialMessage(tenant, now),
    "This company's access has expired. Contact Super Admin.",
  );
});

test("allows configured tenants until their expiry time", () => {
  const tenant = {
    accessConfigured: true,
    accessExpiresAt: new Date(now.getTime() + 1),
  };

  assert.equal(isTenantAccessAllowed(tenant, now), true);
});
