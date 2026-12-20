import assert from "node:assert/strict";
import test from "node:test";
import Holiday from "../models/Holiday";
import { assertPunchAllowed } from "./nonWorkingDay";

test("punches are blocked on Sundays", async (t) => {
  const query = {
    select: () => query,
    lean: async () => null,
  };
  t.mock.method(Holiday, "findOne", () => query);

  await assert.rejects(
    assertPunchAllowed("tenant-id", new Date("2026-12-20T12:00:00.000Z")),
    (error: { statusCode?: number; message?: string }) =>
      error.statusCode === 409 &&
      error.message === "Sunday is a holiday. Punch in and punch out are not allowed.",
  );
});

test("punches are blocked on company holidays", async (t) => {
  const query = {
    select: () => query,
    lean: async () => ({ name: "Company Holiday" }),
  };
  t.mock.method(Holiday, "findOne", () => query);

  await assert.rejects(
    assertPunchAllowed("tenant-id", new Date("2026-12-21T12:00:00.000Z")),
    (error: { statusCode?: number; message?: string }) =>
      error.statusCode === 409 &&
      error.message ===
        "Company Holiday is a holiday. Punch in and punch out are not allowed.",
  );
});
