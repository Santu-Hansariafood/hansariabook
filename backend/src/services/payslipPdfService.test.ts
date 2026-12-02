import assert from "node:assert/strict";
import test from "node:test";
import { buildPayslipPdf } from "./payslipPdfService";
import {
  defaultPayslipTemplate,
  normalizePayslipFooterNote,
} from "./payslipTemplateService";

test("builds a password-protected single-page PDF with the company logo and leave figures", async () => {
  const payslip = {
    _id: "payslip-id",
    payrollRunId: { month: 9, year: 2026 },
    employeeId: {
      name: "Aanya Mehra",
      employeeCode: "HO-1042",
      pfUan: "101234567890",
      esicNumber: "ESI-1042",
      designationId: { title: "Product Designer" },
      departmentId: { name: "Studio" },
    },
    createdAt: new Date("2026-10-01T00:00:00.000Z"),
    grossSalary: 84250,
    totalDeductions: 6850,
    netSalary: 77400,
    presentDays: 21,
    absentDays: 1,
    leaveDays: 2,
    lopDays: 1,
    overtimeHours: 4,
    earnings: {
      basic: 42000,
      hra: 16800,
      conveyance: 3200,
      specialAllowance: 22250,
    },
    deductions: { pf: 5040, esi: 610, pt: 200 },
    employerContributions: { pf: 5040 },
    leaveBalances: Array.from({ length: 12 }, (_, index) => ({
      allotted: 12,
      used: index + 1,
      remaining: 11 - index,
      leaveTypeId: { name: `Leave type ${index + 1}` },
    })),
  };

  const { buffer } = await buildPayslipPdf({
    payslip,
    template: {
      ...defaultPayslipTemplate,
      footerNote:
        "This is a computer-generated payslip and does not require a signature.",
    },
    userPassword: "01011990",
  });
  const pdf = buffer.toString("latin1");
  const pages = pdf.match(/\/Type\s*\/Page\b/g) ?? [];
  const images = pdf.match(/\/Subtype\s*\/Image\b/g) ?? [];

  assert.ok(pdf.startsWith("%PDF-"));
  assert.equal(pages.length, 1);
  assert.equal(images.length, 1);
  assert.match(pdf, /\/Encrypt\b/);
  assert.doesNotMatch(
    pdf,
    /computer-generated payslip and does not require a signature/i,
  );
});

test("removes the legacy system-generated footer but keeps custom footer notes", () => {
  assert.equal(
    normalizePayslipFooterNote(
      "This is a computer-generated payslip and does not require a signature.",
    ),
    "",
  );
  assert.equal(
    normalizePayslipFooterNote("Contact payroll for questions."),
    "Contact payroll for questions.",
  );
});
