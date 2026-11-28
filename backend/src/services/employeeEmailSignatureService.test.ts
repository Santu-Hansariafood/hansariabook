import assert from "node:assert/strict";
import test from "node:test";
import { buildEmployeeEmailSignature } from "./employeeEmailSignatureService";

test("builds a branded employee email signature and escapes profile content", () => {
  const signature = buildEmployeeEmailSignature({
    employee: {
      name: "<script>alert(1)</script>",
      employeeCode: "EMP-102",
      email: "employee@example.com",
      mobile: "+91 9876543210",
      designation: "Designer",
      department: "Creative",
    },
    company: {
      name: "Hansaria Book",
      tagline: "Attendance Management",
      email: "hr@example.com",
      phone: "+91 1111111111",
      logoUrl: "https://example.com/logo.png",
    },
  });

  assert.match(signature.subject, /Hansaria Book email signature/);
  assert.match(signature.signatureHtml, /&lt;script&gt;/);
  assert.doesNotMatch(signature.signatureHtml, /<script>/);
  assert.match(signature.signatureHtml, /https:\/\/example\.com\/logo\.png/);
  assert.match(signature.signatureText, /Designer · Creative/);
  assert.match(signature.html, /Copy it into your email client/);
});
