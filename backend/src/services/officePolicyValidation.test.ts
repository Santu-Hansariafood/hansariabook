import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizePolicyPoints,
  validateOfficePolicyPdf,
} from "./officePolicyValidation";

test("normalizes numbered and plain-text policy points", () => {
  assert.equal(
    normalizePolicyPoints("1. Be punctual\n- Wear your ID card\n\nKeep records"),
    "Be punctual\nWear your ID card\nKeep records",
  );
});

test("rejects empty or oversized policy overviews", () => {
  assert.throws(() => normalizePolicyPoints(" \n "), {
    message: "Enter at least one office policy overview point",
  });
  assert.throws(() => normalizePolicyPoints("x".repeat(501)), {
    message:
      "Office policy must contain at most 100 points, with no point over 500 characters",
  });
});

test("accepts PDF data and sanitizes the attachment filename", () => {
  const result = validateOfficePolicyPdf({
    buffer: Buffer.from("%PDF-1.7\nexample"),
    originalname: "../Office Policy?.pdf",
    mimetype: "application/pdf",
  });
  assert.equal(result.filename, ".._Office Policy_.pdf");
});

test("rejects non-PDF content even when the supplied MIME type claims PDF", () => {
  assert.throws(
    () =>
      validateOfficePolicyPdf({
        buffer: Buffer.from("not a pdf"),
        originalname: "policy.pdf",
        mimetype: "application/pdf",
      }),
    { message: "Upload a valid PDF office policy" },
  );
});
