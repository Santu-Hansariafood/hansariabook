import assert from "node:assert/strict";
import test from "node:test";
import { readPagination } from "./pagination";

test("accepts page sizes greater than 100", () => {
  assert.deepEqual(readPagination({ limit: "250" }), {
    page: 1,
    limit: 250,
    offset: 0,
  });
});

test("continues to reject invalid page sizes", () => {
  assert.throws(
    () => readPagination({ limit: "0" }),
    (error: unknown) =>
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      error.message === "limit must be a positive integer",
  );
});
