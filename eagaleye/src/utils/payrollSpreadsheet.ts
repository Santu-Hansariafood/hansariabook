import type { PayrollImportInputRow } from "../services/payrollImportService";

const columns: {
  header: string;
  key: keyof PayrollImportInputRow;
  width: number;
  optional?: boolean;
}[] = [
  { header: "Employee Code", key: "employeeCode", width: 20 },
  { header: "Basic", key: "basicSalary", width: 16 },
  { header: "HRA", key: "hra", width: 14 },
  { header: "Conveyance", key: "conveyance", width: 16 },
  { header: "Special Allowance", key: "specialAllowance", width: 20 },
  {
    header: "Employee PF",
    key: "pfDeduction",
    width: 16,
    optional: true,
  },
  {
    header: "Employer PF (Optional)",
    key: "employerPfContribution",
    width: 24,
    optional: true,
  },
  { header: "ESI", key: "esiDeduction", width: 14 },
  { header: "Professional Tax", key: "ptDeduction", width: 18 },
  { header: "Present Days", key: "presentDays", width: 16 },
  { header: "Absent Days", key: "absentDays", width: 16 },
  { header: "Leave Days", key: "leaveDays", width: 16 },
  { header: "LOP Days", key: "lopDays", width: 14 },
  { header: "Overtime Hours", key: "overtimeHours", width: 18 },
];

const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string")
      return value.text.trim();
    if ("result" in value) return cellText(value.result);
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    }
    return "";
  }
  return String(value).trim();
};

const numericCellValue = (value: unknown): number | string => {
  if (value === null || value === undefined || value === "") return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : cellText(value);
};

export const downloadPayrollTemplate = async () => {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Hansaria Book";
  workbook.subject = "Payroll register upload";
  const sheet = workbook.addWorksheet("Payroll");
  sheet.columns = columns.map(({ header, key, width }) => ({
    header,
    key,
    width,
  }));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };
  sheet.getRow(1).height = 28;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF14532D" },
  };
  sheet.getColumn(1).numFmt = "@";

  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 28 }, { width: 100 }];
  instructions.addRows([
    ["Hansaria Book payroll register"],
    [
      "How to use",
      "Enter one employee per row on the Payroll sheet. Keep the header row unchanged, choose the payroll month and year in the app, then upload the workbook for admin review.",
    ],
    [
      "Required",
      "Employee Code must match an active employee in this workspace. Enter one row per employee.",
    ],
    [
      "Pay components",
      "Enter non-negative values for Basic, HRA, Conveyance, Special Allowance, employee PF, ESI, and Professional Tax. Employer PF is optional and is shown separately; it is not deducted from in-hand pay.",
    ],
    [
      "Attendance",
      "Enter non-negative Present Days, Absent Days, Leave Days, LOP Days, and Overtime Hours. Day counts cannot exceed the number of days in the selected month.",
    ],
    [
      "Approval",
      "Uploading stages the register only. No payslips are released or emailed until an administrator approves the batch.",
    ],
    [
      "Password protection",
      "After approval, payslip PDFs use the employee date of birth in DDMMYYYY format. Employees without a date of birth are held until it is added.",
    ],
    ["Upload limit", "Up to 500 employee rows per upload."],
  ]);
  instructions.getRow(1).font = {
    bold: true,
    size: 16,
    color: { argb: "FF14532D" },
  };
  instructions.getColumn(1).font = { bold: true };
  instructions.eachRow((row) => {
    row.alignment = { vertical: "top", wrapText: true };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "Hansaria-Book-Payroll-Register.xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const parsePayrollWorkbook = async (
  file: File,
): Promise<PayrollImportInputRow[]> => {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.getWorksheet("Payroll") ?? workbook.worksheets[0];
  if (!sheet)
    throw new Error("The workbook does not contain a Payroll worksheet");

  const columnNumbers = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, columnNumber) => {
    const header = cellText(cell.value).toLocaleLowerCase();
    if (header) columnNumbers.set(header, columnNumber);
  });
  const missingHeaders = columns
    .filter(({ optional }) => !optional)
    .map(({ header }) => header)
    .filter((header) => !columnNumbers.has(header.toLocaleLowerCase()));
  if (missingHeaders.length)
    throw new Error(`Template columns missing: ${missingHeaders.join(", ")}`);

  const rows: PayrollImportInputRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const getValue = (header: string) => {
      const columnNumber = columnNumbers.get(header.toLocaleLowerCase());
      return columnNumber ? row.getCell(columnNumber).value : undefined;
    };
    if (columns.every(({ header }) => cellText(getValue(header)) === ""))
      continue;
    rows.push({
      rowNumber,
      employeeCode: cellText(getValue("Employee Code")).toUpperCase(),
      basicSalary: numericCellValue(getValue("Basic")),
      hra: numericCellValue(getValue("HRA")),
      conveyance: numericCellValue(getValue("Conveyance")),
      specialAllowance: numericCellValue(getValue("Special Allowance")),
      pfDeduction: numericCellValue(
        getValue("Employee PF") ?? getValue("PF"),
      ),
      employerPfContribution: numericCellValue(
        getValue("Employer PF (Optional)"),
      ),
      esiDeduction: numericCellValue(getValue("ESI")),
      ptDeduction: numericCellValue(getValue("Professional Tax")),
      presentDays: numericCellValue(getValue("Present Days")),
      absentDays: numericCellValue(getValue("Absent Days")),
      leaveDays: numericCellValue(getValue("Leave Days")),
      lopDays: numericCellValue(getValue("LOP Days")),
      overtimeHours: numericCellValue(getValue("Overtime Hours")),
    });
  }
  if (!rows.length)
    throw new Error("No payroll rows found in the Payroll worksheet");
  if (rows.length > 500)
    throw new Error("A maximum of 500 employee rows can be uploaded at once");
  return rows;
};
