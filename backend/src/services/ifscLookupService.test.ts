import assert from "node:assert/strict";
import test from "node:test";
import { lookupIfsc } from "./ifscLookupService";

test("validates the IFSC before requesting Razorpay", async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  globalThis.fetch = (async () => {
    requestCount += 1;
    throw new Error("Unexpected request");
  }) as typeof fetch;
  try {
    await assert.rejects(
      lookupIfsc("not-an-ifsc"),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        error.message === "Enter a valid 11-character IFSC code",
    );
    assert.equal(requestCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("returns normalized branch details and shares concurrent lookups", async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  globalThis.fetch = (async (input, init) => {
    requestCount += 1;
    assert.equal(String(input), "https://ifsc.razorpay.com/ZZZZ0000001");
    assert.ok(init?.signal);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        IFSC: "ZZZZ0000001",
        BANK: "Example Bank",
        BRANCH: "Central Branch",
        ADDRESS: "1 Main Street",
        CITY: "Mumbai",
        DISTRICT: "Mumbai",
        STATE: "Maharashtra",
      }),
    } as Response;
  }) as typeof fetch;
  try {
    const [first, second] = await Promise.all([
      lookupIfsc("zzzz0000001"),
      lookupIfsc("ZZZZ0000001"),
    ]);
    assert.deepEqual(first, {
      ifscCode: "ZZZZ0000001",
      bankName: "Example Bank",
      branchName: "Central Branch",
      address: "1 Main Street",
      city: "Mumbai",
      district: "Mumbai",
      state: "Maharashtra",
    });
    assert.deepEqual(second, first);
    assert.equal(requestCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reports an IFSC that Razorpay does not recognize", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    ({ ok: false, status: 404 }) as Response) as typeof fetch;
  try {
    await assert.rejects(
      lookupIfsc("ABCD0000001"),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        error.message === "IFSC code was not found",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
