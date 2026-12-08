import assert from "node:assert/strict";
import test from "node:test";
import webPush = require("web-push");
import { validateEnvironment } from "./environment";

const environmentKeys = [
  "NODE_ENV",
  "EMPLOYEE_PII_ENCRYPTION_KEY",
  "CORS_ORIGINS",
  "TRUST_PROXY_HOPS",
  "PORT",
  "MONGODB_URI",
  "DB_NAME",
  "API_PUBLIC_URL",
  "DEMO_ADMIN_EMAIL",
  "DEMO_ADMIN_OTP",
  "AUTH_COOKIE_SAME_SITE",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "MAIL_FROM",
  "SMTP_SECURE",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SPACEBYTE_ENDPOINT",
  "SPACEBYTE_API_TOKEN",
  "SPACEBYTE_BUCKET",
  "SPACEBYTE_REGION",
  "SPACEBYTE_BASE_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_OAUTH_REDIRECT_URI",
  "GOOGLE_TOKEN_ENCRYPTION_KEY",
  "WEB_PUSH_VAPID_PUBLIC_KEY",
  "WEB_PUSH_VAPID_PRIVATE_KEY",
  "WEB_PUSH_VAPID_SUBJECT",
];

const withEnvironment = (
  overrides: Record<string, string>,
  run: () => void,
) => {
  const previous = new Map(
    environmentKeys.map((key) => [key, process.env[key]]),
  );
  for (const key of environmentKeys) delete process.env[key];
  Object.assign(process.env, {
    NODE_ENV: "test",
    EMPLOYEE_PII_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
    CORS_ORIGINS: "http://localhost:9000",
    ...overrides,
  });
  try {
    run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test("rejects partial Google Calendar credentials without requiring SMTP", () => {
  withEnvironment(
    { GOOGLE_CLIENT_ID: "client-id" },
    () => assert.throws(validateEnvironment, /GOOGLE_CLIENT_ID/),
  );
});

test("validates complete Google Calendar configuration independently of SMTP", () => {
  withEnvironment(
    {
      GOOGLE_CLIENT_ID: "client-id",
      GOOGLE_CLIENT_SECRET: "client-secret",
      GOOGLE_OAUTH_REDIRECT_URI:
        "http://localhost:10000/api/calendar/google/callback",
      GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString("base64"),
    },
    () => assert.doesNotThrow(validateEnvironment),
  );
});

test("allows a callback URL alone when Google Calendar is not enabled", () => {
  withEnvironment(
    {
      GOOGLE_OAUTH_REDIRECT_URI:
        "http://localhost:10000/api/calendar/google/callback",
    },
    () => assert.doesNotThrow(validateEnvironment),
  );
});

test("requires complete SpaceByte storage settings when any are configured", () => {
  withEnvironment(
    { SPACEBYTE_ENDPOINT: "https://spacebyte.in/api/v1" },
    () => assert.throws(validateEnvironment, /SPACEBYTE_API_TOKEN/),
  );
});

test("validates configured SpaceByte endpoint and bucket settings", () => {
  withEnvironment(
    {
      SPACEBYTE_ENDPOINT: "https://spacebyte.in/api/v1",
      SPACEBYTE_API_TOKEN: "private-token",
      SPACEBYTE_BUCKET: "hansariabook",
    },
    () => assert.doesNotThrow(validateEnvironment),
  );
});

test("requires complete VAPID settings when push reminders are enabled", () => {
  withEnvironment(
    { WEB_PUSH_VAPID_PUBLIC_KEY: "public-key" },
    () => assert.throws(validateEnvironment, /must be configured together/),
  );
});

test("validates complete VAPID settings without requiring production credentials", () => {
  const keys = webPush.generateVAPIDKeys();
  withEnvironment(
    {
      WEB_PUSH_VAPID_PUBLIC_KEY: keys.publicKey,
      WEB_PUSH_VAPID_PRIVATE_KEY: keys.privateKey,
      WEB_PUSH_VAPID_SUBJECT: "mailto:push@example.com",
    },
    () => assert.doesNotThrow(validateEnvironment),
  );
});

test("rejects a malformed VAPID key pair", () => {
  const keys = webPush.generateVAPIDKeys();
  withEnvironment(
    {
      WEB_PUSH_VAPID_PUBLIC_KEY: keys.publicKey,
      WEB_PUSH_VAPID_PRIVATE_KEY: "A".repeat(43),
      WEB_PUSH_VAPID_SUBJECT: "mailto:push@example.com",
    },
    () =>
      assert.throws(
        validateEnvironment,
        /matching VAPID key pair/,
      ),
  );
});

test("requires both development demo admin credentials and a six-digit OTP", () => {
  withEnvironment(
    { DEMO_ADMIN_EMAIL: "admin-demo@example.com" },
    () => assert.throws(validateEnvironment, /DEMO_ADMIN_OTP/),
  );
  withEnvironment(
    {
      DEMO_ADMIN_EMAIL: "admin-demo@example.com",
      DEMO_ADMIN_OTP: "12345",
    },
    () => assert.throws(validateEnvironment, /exactly six digits/),
  );
});

test("rejects configured demo admin credentials in production", () => {
  withEnvironment(
    {
      NODE_ENV: "production",
      DEMO_ADMIN_EMAIL: "admin-demo@example.com",
      DEMO_ADMIN_OTP: "123456",
    },
    () => assert.throws(validateEnvironment, /must not be configured in production/),
  );
});

test("requires API_PUBLIC_URL to be an exact HTTPS origin in production", () => {
  withEnvironment(
    {
      NODE_ENV: "production",
      API_PUBLIC_URL: "https://api.hansariabook.in/media",
    },
    () => assert.throws(validateEnvironment, /exact origin/),
  );
});
