import assert from "node:assert/strict";
import test from "node:test";
import { isValidDateOnly } from "./holidayValidation";

test("accepts valid leap-day dates in the required date-only format", () => {
  assert.equal(isValidDateOnly("2024-02-29"), true);
});

test("rejects impossible dates and non-padded date strings", () => {
  assert.equal(isValidDateOnly("2025-02-29"), false);
  assert.equal(isValidDateOnly("2024-2-09"), false);
  assert.equal(isValidDateOnly("not-a-date"), false);
});
