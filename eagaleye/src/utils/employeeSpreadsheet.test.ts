// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseEmployeeWorkbook } from "./employeeSpreadsheet";

describe("parseEmployeeWorkbook", () => {
  it(
    "accepts workbooks without optional education and PF UAN columns",
    async () => {
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Employees");
      sheet.addRow([
        "Employee Name",
        "Mobile",
        "Guardian Name",
        "Emergency Contact Number",
        "Email",
        "Aadhaar Number",
        "PAN",
        "Bank Account Number",
        "IFSC Code",
        "Joining Date",
        "Branch",
        "Department",
        "Designation",
        "Shift",
        "Basic Salary (Monthly INR)",
      ]);
      sheet.addRow([
        "Riya Example",
        "9876543210",
        "Ravi Example",
        "9876543211",
        "riya@example.com",
        "234567890123",
        "ABCDE1234F",
        "123456789",
        "HDFC0000001",
        "2026-01-15",
        "Central",
        "Operations",
        "Analyst",
        "Day",
        50000,
      ]);
      const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
      const arrayBuffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(arrayBuffer).set(bytes);
      const file = { arrayBuffer: async () => arrayBuffer } as File;

      const [row] = await parseEmployeeWorkbook(file);

      expect(row).toMatchObject({
        rowNumber: 2,
        name: "Riya Example",
        email: "riya@example.com",
        pfUan: "",
        secondaryInstitution: "",
        basicSalary: 50000,
      });
    },
    30000,
  );
});
