import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEmployeeLetterContent,
  buildEmployeeLetterPdf,
} from "./employeeLetterService";

const employee = {
  name: "Riya Sharma",
  employeeCode: "EMP101",
  joiningDate: new Date("2024-01-15T00:00:00.000Z"),
  designation: "Analyst",
  department: "Operations",
  branch: "Central Office",
};

test("joining letters use employee record details without adding employment terms", () => {
  const content = buildEmployeeLetterContent({
    type: "joining",
    employee,
    letterDate: new Date("2025-03-01T00:00:00.000Z"),
  });

  assert.match(content, /Riya Sharma/);
  assert.match(content, /EMP101/);
  assert.match(content, /Joining date: 15 January 2024/);
  assert.doesNotMatch(content, /salary|probation|legal|terms/i);
});

test("experience and bonus letters include the HR-provided details", () => {
  const experience = buildEmployeeLetterContent({
    type: "experience",
    employee,
    lastWorkingDate: "2025-02-28",
    letterDate: new Date("2025-03-01T00:00:00.000Z"),
    signatory: { name: "Anita HR", title: "Human Resources" },
  });
  const bonus = buildEmployeeLetterContent({
    type: "bonus",
    employee,
    bonusAmount: 123456.5,
    letterDate: new Date("2025-03-01T00:00:00.000Z"),
    signatory: { name: "Anita HR", title: "Human Resources" },
  });

  assert.match(experience, /Last working date: 28 February 2025/);
  assert.match(bonus, /Bonus amount recorded by HR: INR 1,23,456\.50/);
  for (const content of [experience, bonus]) {
    assert.match(content, /Signature: _+/);
    assert.match(content, /Name: Anita HR/);
    assert.match(content, /Designation: Human Resources/);
    assert.match(content, /Date: 1 March 2025/);
  }
});

test("appointment letters include employee address, salary breakdown, holidays, and HR signer", () => {
  const content = buildEmployeeLetterContent({
    type: "joining",
    employee: {
      ...employee,
      email: "riya@example.com",
      mobile: "9876543210",
      address: ["12 Lake Road", "Kolkata, West Bengal, 700001", "India"],
      employmentType: "FULL_TIME",
    },
    salary: {
      salaryType: "MONTHLY",
      basicSalary: 30000,
      hra: 10000,
      conveyance: 2000,
      specialAllowance: 8000,
      pfDeduction: 1800,
      esiDeduction: 0,
      ptDeduction: 200,
      grossSalary: 50000,
    },
    holidays: [{ name: "Republic Day", date: "2024-01-26" }],
    signatory: { name: "Anita HR", title: "Human Resources" },
    letterDate: new Date("2024-01-01T00:00:00.000Z"),
  });

  assert.match(content, /Appointment Letter/);
  assert.match(content, /12 Lake Road/);
  assert.match(content, /Position: Analyst/);
  assert.match(content, /Gross salary: INR 50,000\.00/);
  assert.match(content, /Estimated net salary: INR 48,000\.00/);
  assert.match(content, /Annual gross salary: INR 6,00,000\.00/);
  assert.match(content, /Republic Day — 26 January 2024/);
  assert.match(content, /Name: Anita HR/);
  assert.match(content, /Designation: Human Resources/);
  assert.match(content, /Date: 1 January 2024/);
});

test("builds a PDF attachment with an employee-specific filename", async () => {
  const pdf = await buildEmployeeLetterPdf({
    title: "Joining Letter",
    employeeCode: employee.employeeCode,
    companyName: "Hansaria Book",
    content: "Joining date: 15 January 2024",
  });

  assert.equal(pdf.filename, "Joining_Letter-EMP101.pdf");
  assert.equal(pdf.buffer.subarray(0, 5).toString(), "%PDF-");
});

test("builds a branded appointment PDF with salary, holidays, and the HR signatory", async () => {
  const pdf = await buildEmployeeLetterPdf({
    type: "joining",
    title: "Appointment Letter",
    employeeCode: employee.employeeCode,
    companyName: "Hansaria Book",
    companyAddress: "Kolkata, India",
    letterhead: "text",
    employee: {
      ...employee,
      address: ["12 Lake Road", "Kolkata, West Bengal"],
      email: "riya@example.com",
      employmentType: "FULL_TIME",
    },
    letterDate: new Date("2024-01-01T00:00:00.000Z"),
    salary: {
      salaryType: "MONTHLY",
      basicSalary: 30000,
      hra: 10000,
      conveyance: 2000,
      specialAllowance: 8000,
      pfDeduction: 1800,
      esiDeduction: 0,
      ptDeduction: 200,
      grossSalary: 50000,
    },
    holidays: [{ name: "Republic Day", date: "2024-01-26" }],
    signatory: { name: "Anita HR", title: "Human Resources" },
    content: "Appointment content",
  });

  assert.equal(pdf.filename, "Appointment_Letter-EMP101.pdf");
  assert.equal(pdf.buffer.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.buffer.length > 1000);
});

test("builds designed experience and bonus PDFs with signatory details", async () => {
  const experiencePdf = await buildEmployeeLetterPdf({
    type: "experience",
    title: "Experience Letter",
    employeeCode: employee.employeeCode,
    companyName: "Hansaria Book",
    content: "Experience certificate",
    employee,
    lastWorkingDate: "2025-02-28",
    letterDate: new Date("2025-03-01T00:00:00.000Z"),
    signatory: { name: "Anita HR", title: "Human Resources" },
  });
  const bonusPdf = await buildEmployeeLetterPdf({
    type: "bonus",
    title: "Bonus Letter",
    employeeCode: employee.employeeCode,
    companyName: "Hansaria Book",
    content: "Bonus notification",
    employee,
    bonusAmount: 123456.5,
    letterDate: new Date("2025-03-01T00:00:00.000Z"),
    signatory: { name: "Anita HR", title: "Human Resources" },
  });

  assert.equal(experiencePdf.buffer.subarray(0, 5).toString(), "%PDF-");
  assert.equal(bonusPdf.buffer.subarray(0, 5).toString(), "%PDF-");
  assert.ok(experiencePdf.buffer.length > 1000);
  assert.ok(bonusPdf.buffer.length > 1000);
});
