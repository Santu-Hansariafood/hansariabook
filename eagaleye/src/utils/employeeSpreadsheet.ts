import type { EmployeeImportRow } from "../services/employeeService";

const columns: {
  header: string;
  key: keyof EmployeeImportRow;
  width: number;
}[] = [
  { header: "Employee Name", key: "name", width: 24 },
  { header: "Mobile", key: "mobile", width: 18 },
  { header: "Email", key: "email", width: 28 },
  { header: "Guardian Name", key: "guardianName", width: 24 },
  {
    header: "Emergency Contact Number",
    key: "emergencyContactNumber",
    width: 24,
  },
  { header: "Aadhaar Number", key: "aadhaarNumber", width: 20 },
  { header: "PAN", key: "panNumber", width: 16 },
  { header: "Voter ID (Optional)", key: "voterId", width: 18 },
  { header: "Bank Account Number", key: "bankAccountNumber", width: 24 },
  { header: "IFSC Code", key: "ifscCode", width: 16 },
  { header: "Secondary Institution", key: "secondaryInstitution", width: 28 },
  {
    header: "Secondary Board / University",
    key: "secondaryBoardOrUniversity",
    width: 30,
  },
  { header: "Secondary Passing Year", key: "secondaryPassingYear", width: 22 },
  {
    header: "Secondary Marks / CGPA",
    key: "secondaryMarksOrGrade",
    width: 22,
  },
  {
    header: "Higher Secondary Institution",
    key: "higherSecondaryInstitution",
    width: 30,
  },
  {
    header: "Higher Secondary Board / University",
    key: "higherSecondaryBoardOrUniversity",
    width: 34,
  },
  {
    header: "Higher Secondary Passing Year",
    key: "higherSecondaryPassingYear",
    width: 28,
  },
  {
    header: "Higher Secondary Marks / CGPA",
    key: "higherSecondaryMarksOrGrade",
    width: 28,
  },
  { header: "Graduation Institution", key: "graduationInstitution", width: 28 },
  {
    header: "Graduation Board / University",
    key: "graduationBoardOrUniversity",
    width: 30,
  },
  { header: "Graduation Passing Year", key: "graduationPassingYear", width: 22 },
  {
    header: "Graduation Marks / CGPA",
    key: "graduationMarksOrGrade",
    width: 22,
  },
  { header: "Masters Institution", key: "mastersInstitution", width: 28 },
  {
    header: "Masters Board / University",
    key: "mastersBoardOrUniversity",
    width: 30,
  },
  { header: "Masters Passing Year", key: "mastersPassingYear", width: 22 },
  { header: "Masters Marks / CGPA", key: "mastersMarksOrGrade", width: 22 },
  { header: "Date of Birth", key: "dateOfBirth", width: 16 },
  { header: "Gender", key: "gender", width: 16 },
  { header: "Blood Group", key: "bloodGroup", width: 16 },
  { header: "Address", key: "address", width: 32 },
  { header: "Village / Locality", key: "village", width: 22 },
  { header: "Post Office", key: "postOffice", width: 22 },
  { header: "PIN Code", key: "pinCode", width: 14 },
  { header: "District", key: "district", width: 22 },
  { header: "State", key: "state", width: 24 },
  { header: "Country", key: "country", width: 18 },
  { header: "Joining Date", key: "joiningDate", width: 16 },
  { header: "Branch", key: "branchName", width: 22 },
  { header: "Department", key: "departmentName", width: 22 },
  { header: "Designation", key: "designationTitle", width: 22 },
  { header: "Shift", key: "shiftName", width: 18 },
  { header: "Employment Type", key: "employmentType", width: 18 },
  { header: "PF UAN", key: "pfUan", width: 20 },
  { header: "ESIC Number", key: "esicNumber", width: 20 },
  { header: "Insurance Provider", key: "insuranceProvider", width: 24 },
  {
    header: "Insurance Policy Number",
    key: "insurancePolicyNumber",
    width: 24,
  },
  { header: "Salary Type", key: "salaryType", width: 16 },
  { header: "Basic Salary (Monthly INR)", key: "basicSalary", width: 24 },
  { header: "HRA", key: "hra", width: 14 },
  { header: "Conveyance", key: "conveyance", width: 16 },
  { header: "Special Allowance", key: "specialAllowance", width: 20 },
  { header: "Employee PF Contribution", key: "pfDeduction", width: 24 },
  {
    header: "Employer PF Contribution (Optional)",
    key: "employerPfContribution",
    width: 32,
  },
  { header: "ESI Deduction", key: "esiDeduction", width: 16 },
  { header: "Professional Tax", key: "ptDeduction", width: 18 },
];

const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string")
      return value.text.trim();
    if ("result" in value) return cellText(value.result);
    if ("richText" in value && Array.isArray(value.richText))
      return value.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    return "";
  }
  return String(value).trim();
};

const dateCellValue = (value: unknown) => {
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "number" && value > 20000) {
    return formatDate(new Date(Date.UTC(1899, 11, 30) + value * 86400000));
  }
  return cellText(value);
};

const numericCellValue = (value: unknown) => {
  if (value === null || value === undefined || value === "") return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : cellText(value);
};

export const downloadEmployeeTemplate = async () => {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Hansaria Book";
  workbook.subject = "Employee bulk import template";

  const sheet = workbook.addWorksheet("Employees");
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
  for (const key of [
    "mobile",
    "aadhaarNumber",
    "panNumber",
    "voterId",
    "bankAccountNumber",
    "ifscCode",
    "pfUan",
    "esicNumber",
    "insurancePolicyNumber",
    "pinCode",
  ]) {
    const columnIndex = columns.findIndex((column) => column.key === key) + 1;
    sheet.getColumn(columnIndex).numFmt = "@";
  }

  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 28 }, { width: 104 }];
  instructions.addRows([
    ["Hansaria Book employee import"],
    [
      "How to use",
      "Add one employee per row on the Employees sheet. Keep the header row unchanged, then upload this workbook from Admin > Employees.",
    ],
    [
      "Required fields",
      "Employee Name, Mobile, Email, Guardian Name, Emergency Contact Number, Aadhaar Number, PAN, Bank Account Number, IFSC Code, Date of Birth, Gender, Blood Group, Joining Date, Branch, Department, Designation, Shift, and Basic Salary (Monthly INR).",
    ],
    [
      "Organization names",
      "Branch, Department, Designation, and Shift must exactly match active records already configured in this workspace.",
    ],
    [
      "Salary",
      "Salary Type must be MONTHLY. Enter non-negative INR amounts. Gross is Basic + HRA + Conveyance + Special Allowance. Employee PF, ESI, and Professional Tax are deductions and cannot exceed gross. Employer PF is a separate optional contribution and is not deducted from take-home pay.",
    ],
    [
      "Identity and bank details",
      "Aadhaar and PAN are required; voter ID is optional. Bank account and IFSC are required. Aadhaar, PAN, voter ID, and bank account are encrypted by the backend. IFSC values are checked against Razorpay's public IFSC lookup.",
    ],
    [
      "Education",
      "All education records are optional. If you provide a qualification, enter its Institution, Board / University, Passing Year, and Marks / CGPA.",
    ],
    [
      "Other identifiers",
      "PF UAN, ESIC Number, Insurance Provider, and Insurance Policy Number are optional. If provided, PF UAN must contain exactly 12 digits.",
    ],
    [
      "Address",
      "Village / Locality, Post Office, PIN Code, District, and State are optional. Country defaults to India.",
    ],
    ["Dates", "Use YYYY-MM-DD for Date of Birth and Joining Date."],
    ["Employment Type", "Use FULL_TIME, PART_TIME, CONTRACT, or INTERN."],
    [
      "Upload limit",
      "Up to 500 employee rows per upload. Rows are reported individually; invalid rows are not imported.",
    ],
    [
      "Example",
      "Name: Alex Morgan | Branch: Central Office | Department: Operations | Designation: Analyst | Shift: Day Shift | Employment Type: FULL_TIME | Salary Type: MONTHLY | Basic: 50000",
    ],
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
  anchor.download = "Hansaria-Book-Employee-Import-Template.xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const parseEmployeeWorkbook = async (
  file: File,
): Promise<EmployeeImportRow[]> => {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.getWorksheet("Employees") ?? workbook.worksheets[0];
  if (!sheet)
    throw new Error("The workbook does not contain an Employees worksheet");

  const columnNumbers = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, columnNumber) => {
    const header = cellText(cell.value).toLocaleLowerCase();
    if (header) columnNumbers.set(header, columnNumber);
  });
  const requiredHeaders = [
    "employee name",
    "mobile",
    "guardian name",
    "emergency contact number",
    "email",
    "aadhaar number",
    "pan",
    "bank account number",
    "ifsc code",
    "date of birth",
    "gender",
    "blood group",
    "joining date",
    "branch",
    "department",
    "designation",
    "shift",
    "basic salary (monthly inr)",
  ];
  const missingHeaders = requiredHeaders.filter(
    (header) => !columnNumbers.has(header),
  );
  if (missingHeaders.length)
    throw new Error(`Template columns missing: ${missingHeaders.join(", ")}`);

  const rows: EmployeeImportRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const getValue = (header: string) => {
      const columnNumber = columnNumbers.get(header.toLocaleLowerCase());
      return columnNumber ? row.getCell(columnNumber).value : undefined;
    };
    const values = columns.map(({ header }) => getValue(header));
    if (values.every((value) => cellText(value) === "")) continue;

    rows.push({
      rowNumber,
      name: cellText(getValue("Employee Name")),
      mobile: cellText(getValue("Mobile")),
      email: cellText(getValue("Email")),
      guardianName: cellText(getValue("Guardian Name")),
      emergencyContactNumber: cellText(
        getValue("Emergency Contact Number"),
      ),
      aadhaarNumber: cellText(getValue("Aadhaar Number")),
      panNumber: cellText(getValue("PAN")),
      voterId: cellText(getValue("Voter ID (Optional)")),
      bankAccountNumber: cellText(getValue("Bank Account Number")),
      ifscCode: cellText(getValue("IFSC Code")),
      secondaryInstitution: cellText(getValue("Secondary Institution")),
      secondaryBoardOrUniversity: cellText(
        getValue("Secondary Board / University"),
      ),
      secondaryPassingYear: cellText(getValue("Secondary Passing Year")),
      secondaryMarksOrGrade: cellText(getValue("Secondary Marks / CGPA")),
      higherSecondaryInstitution: cellText(
        getValue("Higher Secondary Institution"),
      ),
      higherSecondaryBoardOrUniversity: cellText(
        getValue("Higher Secondary Board / University"),
      ),
      higherSecondaryPassingYear: cellText(
        getValue("Higher Secondary Passing Year"),
      ),
      higherSecondaryMarksOrGrade: cellText(
        getValue("Higher Secondary Marks / CGPA"),
      ),
      graduationInstitution: cellText(getValue("Graduation Institution")),
      graduationBoardOrUniversity: cellText(
        getValue("Graduation Board / University"),
      ),
      graduationPassingYear: cellText(getValue("Graduation Passing Year")),
      graduationMarksOrGrade: cellText(getValue("Graduation Marks / CGPA")),
      mastersInstitution: cellText(getValue("Masters Institution")),
      mastersBoardOrUniversity: cellText(
        getValue("Masters Board / University"),
      ),
      mastersPassingYear: cellText(getValue("Masters Passing Year")),
      mastersMarksOrGrade: cellText(getValue("Masters Marks / CGPA")),
      dateOfBirth: dateCellValue(getValue("Date of Birth")),
      gender: cellText(getValue("Gender")),
      bloodGroup: cellText(getValue("Blood Group")).toUpperCase(),
      address: cellText(getValue("Address")),
      village: cellText(getValue("Village / Locality")),
      postOffice: cellText(getValue("Post Office")),
      pinCode: cellText(getValue("PIN Code")),
      district: cellText(getValue("District")),
      state: cellText(getValue("State")),
      country: cellText(getValue("Country")),
      joiningDate: dateCellValue(getValue("Joining Date")),
      branchName: cellText(getValue("Branch")),
      departmentName: cellText(getValue("Department")),
      designationTitle: cellText(getValue("Designation")),
      shiftName: cellText(getValue("Shift")),
      employmentType: cellText(getValue("Employment Type")),
      pfUan: cellText(getValue("PF UAN")),
      esicNumber: cellText(getValue("ESIC Number")),
      insuranceProvider: cellText(getValue("Insurance Provider")),
      insurancePolicyNumber: cellText(getValue("Insurance Policy Number")),
      salaryType: (
        cellText(getValue("Salary Type")) || "MONTHLY"
      ).toUpperCase(),
      basicSalary: numericCellValue(getValue("Basic Salary (Monthly INR)")),
      hra: numericCellValue(getValue("HRA")),
      conveyance: numericCellValue(getValue("Conveyance")),
      specialAllowance: numericCellValue(getValue("Special Allowance")),
      pfDeduction: numericCellValue(
        getValue("Employee PF Contribution") ?? getValue("PF Deduction"),
      ),
      employerPfContribution: numericCellValue(
        getValue("Employer PF Contribution (Optional)"),
      ),
      esiDeduction: numericCellValue(getValue("ESI Deduction")),
      ptDeduction: numericCellValue(getValue("Professional Tax")),
    });
  }

  if (!rows.length)
    throw new Error("No employee rows found in the Employees worksheet");
  if (rows.length > 500)
    throw new Error("A maximum of 500 employee rows can be uploaded at once");
  return rows;
};
