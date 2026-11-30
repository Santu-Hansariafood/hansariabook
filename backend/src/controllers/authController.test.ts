import assert from "node:assert/strict";
import test from "node:test";
import {
  getDemoAdminOtp,
  isConfiguredDemoAdmin,
  supportsEmailOtpLogin,
} from "./authController";

test("demo OTP is limited to the configured demo admin and disabled in production", () => {
  const keys = ["NODE_ENV", "DEMO_ADMIN_EMAIL", "DEMO_ADMIN_OTP"] as const;
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  process.env.NODE_ENV = "development";
  process.env.DEMO_ADMIN_EMAIL = "admin-demo@example.com";
  process.env.DEMO_ADMIN_OTP = "123456";
  try {
    assert.deepEqual(getDemoAdminOtp(), {
      email: "admin-demo@example.com",
      otp: "123456",
    });
    assert.equal(
      isConfiguredDemoAdmin({
        email: "admin-demo@example.com",
        role: "admin",
        isDemo: true,
      }),
      true,
    );
    assert.equal(
      isConfiguredDemoAdmin({
        email: "admin-demo@example.com",
        role: "admin",
        isDemo: false,
      }),
      false,
    );
    assert.equal(
      isConfiguredDemoAdmin({
        email: "admin-demo@example.com",
        role: "hr",
        isDemo: true,
      }),
      false,
    );

    process.env.NODE_ENV = "production";
    assert.equal(getDemoAdminOtp(), null);
    assert.equal(
      isConfiguredDemoAdmin({
        email: "admin-demo@example.com",
        role: "admin",
        isDemo: true,
      }),
      false,
    );
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("super-admin accounts support email OTP login", () => {
  assert.equal(supportsEmailOtpLogin("superadmin"), true);
  assert.equal(supportsEmailOtpLogin("admin"), true);
  assert.equal(supportsEmailOtpLogin("unrecognized"), false);
});
