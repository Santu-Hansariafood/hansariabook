import PDFDocument from "pdfkit";

export type EmployeeLetterType = "joining" | "experience" | "bonus";
export type EmployeeLetterhead = "company" | "text";

export interface EmployeeLetterProfile {
  name: string;
  employeeCode: string;
  joiningDate: Date | string;
  designation?: string;
  department?: string;
  branch?: string;
  employmentType?: string;
  email?: string;
  mobile?: string;
  address?: string[];
}

export interface EmployeeLetterSalary {
  salaryType: string;
  basicSalary: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  pfDeduction: number;
  esiDeduction: number;
  ptDeduction: number;
  grossSalary: number;
}

export interface EmployeeLetterHoliday {
  name: string;
  date: string;
}

export interface EmployeeLetterSignatory {
  name: string;
  title: string;
}

export interface EmployeeLetterCompany {
  name: string;
  tagline?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface EmployeeLetterData {
  type: EmployeeLetterType;
  employee: EmployeeLetterProfile;
  lastWorkingDate?: string;
  bonusAmount?: number;
  letterDate?: Date;
  salary?: EmployeeLetterSalary;
  holidays?: EmployeeLetterHoliday[];
  signatory?: EmployeeLetterSignatory;
}

const formatDate = (value: Date | string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));

const formatMoney = (value: number) =>
  `INR ${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatEmploymentType = (value?: string) =>
  value
    ? value
        .toLowerCase()
        .split("_")
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join(" ")
    : undefined;

export const getEmployeeLetterTitle = (type: EmployeeLetterType) =>
  type === "joining"
    ? "Appointment Letter"
    : `${type[0].toUpperCase()}${type.slice(1)} Letter`;

export const buildEmployeeLetterContent = ({
  type,
  employee,
  lastWorkingDate,
  bonusAmount,
  letterDate = new Date(),
  salary,
  holidays = [],
  signatory,
}: EmployeeLetterData) => {
  const lines = [
    getEmployeeLetterTitle(type),
    `Date: ${formatDate(letterDate)}`,
  ];

  if (type === "joining") {
    lines.push(
      "",
      "To,",
      employee.name,
      ...(employee.address ?? []),
      ...(employee.email ? [`Email: ${employee.email}`] : []),
      ...(employee.mobile ? [`Phone: ${employee.mobile}`] : []),
      "",
      `Subject: Appointment as ${employee.designation || "Employee"}`,
      "",
      `Dear ${employee.name},`,
      "",
      `We are pleased to appoint you as ${employee.designation || "Employee"}${employee.department ? ` in the ${employee.department} department` : ""}${employee.branch ? ` at ${employee.branch}` : ""}, effective ${formatDate(employee.joiningDate)}.`,
      "",
      "Employment details",
      `Employee code: ${employee.employeeCode}`,
      ...(employee.designation ? [`Position: ${employee.designation}`] : []),
      ...(employee.department ? [`Department: ${employee.department}`] : []),
      ...(employee.branch ? [`Work location: ${employee.branch}`] : []),
      ...(formatEmploymentType(employee.employmentType)
        ? [`Employment type: ${formatEmploymentType(employee.employmentType)}`]
        : []),
      `Joining date: ${formatDate(employee.joiningDate)}`,
    );
    if (salary) {
      const deductions =
        salary.pfDeduction + salary.esiDeduction + salary.ptDeduction;
      const netSalary = Math.max(0, salary.grossSalary - deductions);
      lines.push(
        "",
        "Salary structure",
        `Salary basis: ${salary.salaryType.toLowerCase()}`,
        `Basic salary: ${formatMoney(salary.basicSalary)}`,
        `House rent allowance: ${formatMoney(salary.hra)}`,
        `Conveyance allowance: ${formatMoney(salary.conveyance)}`,
        `Special allowance: ${formatMoney(salary.specialAllowance)}`,
        `Gross salary: ${formatMoney(salary.grossSalary)}`,
        `Provident fund deduction: ${formatMoney(salary.pfDeduction)}`,
        `Employee insurance deduction: ${formatMoney(salary.esiDeduction)}`,
        `Professional tax deduction: ${formatMoney(salary.ptDeduction)}`,
        `Estimated net salary: ${formatMoney(netSalary)}`,
        ...(salary.salaryType === "MONTHLY"
          ? [`Annual gross salary: ${formatMoney(salary.grossSalary * 12)}`]
          : []),
        "Amounts are subject to applicable statutory deductions and payroll processing.",
      );
    }
    lines.push("", `Company holidays (${new Date(employee.joiningDate).getUTCFullYear()})`);
    if (holidays.length) {
      lines.push(
        ...holidays.map(
          (holiday, index) =>
            `${index + 1}. ${holiday.name} — ${formatDate(`${holiday.date}T00:00:00.000Z`)}`,
        ),
      );
    } else {
      lines.push("No company holidays have been published for this year.");
    }
    lines.push(
      "",
      "We welcome you to the team and look forward to working with you.",
      "",
      "Regards,",
      "",
      "Signature: ______________________________",
      `Name: ${signatory?.name || "Human Resources"}`,
      `Designation: ${signatory?.title || "HR / Authorized Signatory"}`,
      `Date: ${formatDate(letterDate)}`,
    );
  } else {
    if (type === "experience") {
      lines.push(
        "",
        "To,",
        employee.name,
        ...(employee.address ?? []),
        "",
        "Subject: Experience certificate",
        "",
        `Dear ${employee.name},`,
        "",
        `This is to certify that ${employee.name} (Employee Code: ${employee.employeeCode}) was employed with us as ${employee.designation || "an employee"}${employee.department ? ` in the ${employee.department} department` : ""} from ${formatDate(employee.joiningDate)} to ${formatDate(lastWorkingDate!)}.`,
        "",
        "Employment record",
        `Employee name: ${employee.name}`,
        `Employee code: ${employee.employeeCode}`,
        ...(employee.designation ? [`Designation: ${employee.designation}`] : []),
        ...(employee.department ? [`Department: ${employee.department}`] : []),
        `Joining date: ${formatDate(employee.joiningDate)}`,
        `Last working date: ${formatDate(lastWorkingDate!)}`,
        "",
        "We thank them for their contribution and wish them success in their future endeavors.",
        "",
        "This certificate is issued upon the employee's request for official purposes.",
        "",
        "Regards,",
        "",
        "Signature: ______________________________",
        `Name: ${signatory?.name || "Human Resources"}`,
        `Designation: ${signatory?.title || "HR / Authorized Signatory"}`,
        `Date: ${formatDate(letterDate)}`,
      );
    } else {
      const formattedAmount = new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(bonusAmount!);
      lines.push(
        "",
        "To,",
        employee.name,
        ...(employee.address ?? []),
        "",
        "Subject: Bonus notification",
        "",
        `Dear ${employee.name},`,
        "",
        `This letter confirms the bonus amount recorded for you by Human Resources.`,
        "",
        "Bonus details",
        `Employee name: ${employee.name}`,
        `Employee code: ${employee.employeeCode}`,
        ...(employee.designation ? [`Designation: ${employee.designation}`] : []),
        ...(employee.department ? [`Department: ${employee.department}`] : []),
        `Bonus amount recorded by HR: INR ${formattedAmount}`,
        "",
        "Please contact Human Resources if you have any questions about this notification.",
        "",
        "Regards,",
        "",
        "Signature: ______________________________",
        `Name: ${signatory?.name || "Human Resources"}`,
        `Designation: ${signatory?.title || "HR / Authorized Signatory"}`,
        `Date: ${formatDate(letterDate)}`,
      );
    }
  }

  return lines.join("\n");
};

const PAGE_MARGIN = 56;
const FOOTER_RESERVE = 90;

const BRAND = {
  heading: "#173a29",
  body: "#202923",
  muted: "#59685e",
  faint: "#7b877e",
  line: "#dbe4de",
  panel: "#f1f6f2",
} as const;

const contentWidth = (doc) => doc.page.width - PAGE_MARGIN * 2;

const ensurePageSpace = (doc, height: number) => {
  if (doc.y + height > doc.page.height - FOOTER_RESERVE) doc.addPage();
};

const truncatePdfText = (doc, value: string, width: number) => {
  let text = value;
  if (doc.widthOfString(text) <= width) return text;
  while (text.length > 1 && doc.widthOfString(`${text}…`) > width) {
    text = text.slice(0, -1);
  }
  return `${text}…`;
};

const drawCompanyHeader = (
  doc,
  company: EmployeeLetterCompany,
  companyLogo?: Buffer,
) => {
  const left = PAGE_MARGIN;
  const right = doc.page.width - PAGE_MARGIN;
  let textLeft = left;
  if (companyLogo) {
    doc.roundedRect(left, 44, 64, 58, 8).fill(BRAND.panel);
    doc.image(companyLogo, left + 7, 50, { fit: [50, 46] });
    textLeft = left + 78;
  }
  const textWidth = right - textLeft;

  doc
    .font("Helvetica-Bold")
    .fontSize(17)
    .fillColor(BRAND.heading)
    .text(truncatePdfText(doc, company.name, textWidth), textLeft, 46, {
      width: textWidth,
      lineBreak: false,
    });

  let detailsY = 70;
  if (company.tagline) {
    doc.font("Helvetica-Oblique").fontSize(8.5).fillColor(BRAND.muted);
    doc.text(
      truncatePdfText(doc, company.tagline, textWidth),
      textLeft,
      detailsY,
      { width: textWidth, lineBreak: false },
    );
    detailsY += 12;
  }
  const contactLines = [
    company.address ? truncatePdfText(doc, company.address, textWidth) : "",
    [company.email, company.phone].filter(Boolean).join("  ·  "),
  ].filter(Boolean);
  if (contactLines.length) {
    doc.font("Helvetica").fontSize(7.8).fillColor(BRAND.faint);
    contactLines.slice(0, 2).forEach((line, index) => {
      doc.text(
        truncatePdfText(doc, line, textWidth),
        textLeft,
        detailsY + index * 10.5,
        { width: textWidth, lineBreak: false },
      );
    });
  }

  doc
    .moveTo(left, 108)
    .lineTo(right, 108)
    .lineWidth(1.4)
    .strokeColor(BRAND.heading)
    .stroke();
  doc
    .moveTo(left, 112)
    .lineTo(right, 112)
    .lineWidth(0.5)
    .strokeColor(BRAND.line)
    .stroke();
  doc.y = 128;
};

const drawTitleBlock = (doc, title: string, letterDate: Date, width: number) => {
  ensurePageSpace(doc, 74);
  let y = doc.y;
  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(BRAND.heading)
    .text(title.toUpperCase(), PAGE_MARGIN, y, {
      width,
      align: "center",
      characterSpacing: 1.4,
    });
  y = doc.y + 5;
  const centerX = PAGE_MARGIN + width / 2;
  doc
    .moveTo(centerX - 34, y)
    .lineTo(centerX + 34, y)
    .lineWidth(2)
    .strokeColor(BRAND.heading)
    .stroke();
  y += 14;
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(BRAND.muted)
    .text(`Date: ${formatDate(letterDate)}`, PAGE_MARGIN, y, {
      width,
      align: "right",
      lineBreak: false,
    });
  y = doc.y + 7;
  doc
    .moveTo(PAGE_MARGIN, y)
    .lineTo(PAGE_MARGIN + width, y)
    .lineWidth(0.5)
    .strokeColor(BRAND.line)
    .stroke();
  doc.y = y + 16;
};

const drawRecipientBlock = (
  doc,
  employee: EmployeeLetterProfile,
  width: number,
) => {
  ensurePageSpace(doc, 72);
  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(BRAND.body)
    .text("To,", PAGE_MARGIN, doc.y, { width });
  doc.moveDown(0.25);
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(BRAND.heading)
    .text(employee.name, PAGE_MARGIN, doc.y, { width });
  doc.font("Helvetica").fontSize(9).fillColor(BRAND.muted);
  for (const line of employee.address ?? []) {
    doc.text(line, { width, lineGap: 1 });
  }
  if (employee.email) doc.text(`Email: ${employee.email}`, { width });
  if (employee.mobile) doc.text(`Phone: ${employee.mobile}`, { width });
  doc.moveDown(0.9);
};

const drawSubjectLine = (doc, subject: string, width: number) => {
  ensurePageSpace(doc, 42);
  const label = `Subject: ${subject}`;
  doc.font("Helvetica-Bold").fontSize(9.5);
  const boxHeight = Math.max(
    25,
    doc.heightOfString(label, { width: width - 24 }) + 16,
  );
  const y = doc.y;
  doc.roundedRect(PAGE_MARGIN, y, width, boxHeight, 3).fill(BRAND.panel);
  doc.roundedRect(PAGE_MARGIN, y, 3, boxHeight, 1.5).fill(BRAND.heading);
  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(BRAND.heading)
    .text(label, PAGE_MARGIN + 12, y + 8, { width: width - 24, lineGap: 1 });
  doc.y = y + boxHeight + 14;
};

const drawSectionHeading = (doc, title: string, width: number) => {
  ensurePageSpace(doc, 42);
  const y = doc.y + 6;
  doc.roundedRect(PAGE_MARGIN, y, width, 24, 3).fill(BRAND.panel);
  doc.roundedRect(PAGE_MARGIN, y, 3, 24, 1.5).fill(BRAND.heading);
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(BRAND.heading)
    .text(title.toUpperCase(), PAGE_MARGIN + 12, y + 8, {
      width: width - 24,
      characterSpacing: 0.6,
      lineBreak: false,
    });
  doc.y = y + 32;
};

const drawDetailRow = (
  doc,
  label: string,
  value: string,
  width: number,
  emphasize = false,
) => {
  const labelWidth = Math.round(width * 0.42);
  const valueWidth = width - labelWidth - 12;
  doc.font(emphasize ? "Helvetica-Bold" : "Helvetica").fontSize(9.5);
  const height = Math.max(
    22,
    doc.heightOfString(value, { width: valueWidth, lineGap: 1 }) + 14,
  );
  ensurePageSpace(doc, height + 2);
  const y = doc.y;
  if (emphasize) {
    doc.roundedRect(PAGE_MARGIN, y, width, height, 2).fill(BRAND.panel);
  } else {
    doc.roundedRect(PAGE_MARGIN, y, width, height, 2).fill("#ffffff");
  }
  doc
    .font(emphasize ? "Helvetica-Bold" : "Helvetica")
    .fontSize(9.5)
    .fillColor(BRAND.muted)
    .text(label, PAGE_MARGIN + 10, y + 7, {
      width: labelWidth - 14,
      lineBreak: false,
    });
  doc
    .font(emphasize ? "Helvetica-Bold" : "Helvetica")
    .fontSize(9.5)
    .fillColor(emphasize ? BRAND.heading : BRAND.body)
    .text(value, PAGE_MARGIN + labelWidth, y + 7, {
      width: valueWidth,
      lineGap: 1,
    });
  doc
    .moveTo(PAGE_MARGIN, y + height)
    .lineTo(PAGE_MARGIN + width, y + height)
    .lineWidth(0.5)
    .strokeColor(BRAND.line)
    .stroke();
  doc.y = y + height + 1;
};

const drawLetterSignatory = (
  doc,
  companyName: string,
  signatory: EmployeeLetterSignatory,
  letterDate: Date,
  width: number,
) => {
  ensurePageSpace(doc, 156);
  doc.moveDown(0.8);
  const blockWidth = Math.min(232, width * 0.52);
  const blockX = PAGE_MARGIN + width - blockWidth;
  doc
    .font("Helvetica")
    .fontSize(9.5)
    .fillColor(BRAND.body)
    .text("Yours sincerely,", blockX, doc.y, { width: blockWidth });
  const lineY = doc.y + 44;
  doc
    .moveTo(blockX, lineY)
    .lineTo(blockX + blockWidth - 26, lineY)
    .lineWidth(0.8)
    .strokeColor(BRAND.heading)
    .stroke();
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(BRAND.heading)
    .text(signatory.name, blockX, lineY + 7, { width: blockWidth });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(BRAND.muted)
    .text(signatory.title, blockX, doc.y, { width: blockWidth });
  doc.text(`For ${companyName}`, blockX, doc.y, { width: blockWidth });
  doc
    .fontSize(8.5)
    .fillColor(BRAND.faint)
    .text(`Date: ${formatDate(letterDate)}`, blockX, doc.y, {
      width: blockWidth,
    });
  doc.y += 8;
};

const drawPageFooter = (
  doc,
  companyName: string,
  pageNumber: number,
  pageCount: number,
) => {
  const left = PAGE_MARGIN;
  const right = doc.page.width - PAGE_MARGIN;
  const y = doc.page.height - 46;
  doc
    .moveTo(left, y - 12)
    .lineTo(right, y - 12)
    .lineWidth(0.5)
    .strokeColor(BRAND.line)
    .stroke();
  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(BRAND.faint)
    .text(`${companyName} · Confidential employee document`, left, y, {
      width: right - left,
      lineBreak: false,
    });
  doc.text(`Page ${pageNumber} of ${pageCount}`, left, y, {
    width: right - left,
    align: "right",
    lineBreak: false,
  });
};

const buildAppointmentPdf = (
  doc,
  {
    employee,
    company,
    companyLogo,
    letterDate,
    salary,
    holidays,
    signatory,
    letterhead,
  }: {
    employee: EmployeeLetterProfile;
    company: EmployeeLetterCompany;
    companyLogo?: Buffer;
    letterDate: Date;
    salary: EmployeeLetterSalary;
    holidays: EmployeeLetterHoliday[];
    signatory: EmployeeLetterSignatory;
    letterhead: EmployeeLetterhead;
  },
) => {
  const width = contentWidth(doc);
  drawCompanyHeader(
    doc,
    company,
    letterhead === "company" ? companyLogo : undefined,
  );
  drawTitleBlock(doc, "Appointment Letter", letterDate, width);
  drawRecipientBlock(doc, employee, width);
  drawSubjectLine(
    doc,
    `Appointment as ${employee.designation || "Employee"}`,
    width,
  );

  doc.font("Helvetica").fontSize(9.5).fillColor(BRAND.body);
  doc.text(`Dear ${employee.name},`, PAGE_MARGIN, doc.y, { width });
  doc.moveDown(0.45);
  doc.text(
    `We are pleased to appoint you as ${employee.designation || "Employee"}${employee.department ? ` in the ${employee.department} department` : ""}${employee.branch ? ` at ${employee.branch}` : ""}, effective ${formatDate(employee.joiningDate)}. We welcome you to the team and look forward to a successful association.`,
    { width, lineGap: 4, align: "justify" },
  );
  doc.moveDown(0.5);

  drawSectionHeading(doc, "Employment details", width);
  drawDetailRow(doc, "Employee name", employee.name, width, true);
  drawDetailRow(doc, "Employee code", employee.employeeCode, width, true);
  drawDetailRow(doc, "Position", employee.designation || "Not specified", width);
  drawDetailRow(doc, "Department", employee.department || "Not specified", width);
  drawDetailRow(doc, "Work location", employee.branch || "Not specified", width);
  drawDetailRow(
    doc,
    "Employment type",
    formatEmploymentType(employee.employmentType) || "Not specified",
    width,
  );
  drawDetailRow(doc, "Joining date", formatDate(employee.joiningDate), width, true);

  drawSectionHeading(doc, `Salary structure (${salary.salaryType.toLowerCase()})`, width);
  const payItems: Array<[string, number]> = [
    ["Basic salary", salary.basicSalary],
    ["House rent allowance", salary.hra],
    ["Conveyance allowance", salary.conveyance],
    ["Special allowance", salary.specialAllowance],
    ["Gross salary", salary.grossSalary],
    ["Provident fund deduction", salary.pfDeduction],
    ["Employee insurance deduction", salary.esiDeduction],
    ["Professional tax deduction", salary.ptDeduction],
    [
      "Estimated net salary",
      Math.max(
        0,
        salary.grossSalary -
          salary.pfDeduction -
          salary.esiDeduction -
          salary.ptDeduction,
      ),
    ],
  ];
  for (const [label, amount] of payItems) {
    drawDetailRow(
      doc,
      label,
      formatMoney(amount),
      width,
      label.includes("Gross") || label.includes("net"),
    );
  }
  if (salary.salaryType === "MONTHLY") {
    drawDetailRow(
      doc,
      "Annual gross salary",
      formatMoney(salary.grossSalary * 12),
      width,
      true,
    );
  }
  ensurePageSpace(doc, 30);
  doc.moveDown(0.3);
  doc.font("Helvetica-Oblique").fontSize(8).fillColor(BRAND.muted);
  doc.text(
    "Amounts are stated before applicable statutory deductions and are subject to payroll processing.",
    { width, lineGap: 2 },
  );

  drawSectionHeading(
    doc,
    `Company holidays (${new Date(employee.joiningDate).getUTCFullYear()})`,
    width,
  );
  if (holidays.length) {
    holidays.forEach((holiday) => {
      ensurePageSpace(doc, 20);
      doc.font("Helvetica").fontSize(9).fillColor(BRAND.body);
      doc.text(
        `•  ${holiday.name} — ${formatDate(`${holiday.date}T00:00:00.000Z`)}`,
        PAGE_MARGIN + 6,
        doc.y,
        { width: width - 12 },
      );
      doc.moveDown(0.2);
    });
  } else {
    doc.font("Helvetica").fontSize(9).fillColor(BRAND.body);
    doc.text("No company holidays have been published for this year.", {
      width,
    });
  }

  ensurePageSpace(doc, 150);
  doc.moveDown(0.8);
  doc.font("Helvetica").fontSize(9.5).fillColor(BRAND.body);
  doc.text(
    "Please contact Human Resources if you have questions about your appointment or compensation.",
    { width, lineGap: 4 },
  );
  drawLetterSignatory(doc, company.name, signatory, letterDate, width);
};

const buildStandardEmployeeLetterPdf = (
  doc,
  {
    type,
    title,
    employee,
    company,
    companyLogo,
    letterDate,
    lastWorkingDate,
    bonusAmount,
    signatory,
  }: {
    type: "experience" | "bonus";
    title: string;
    employee: EmployeeLetterProfile;
    company: EmployeeLetterCompany;
    companyLogo?: Buffer;
    letterDate: Date;
    lastWorkingDate?: string;
    bonusAmount?: number;
    signatory: EmployeeLetterSignatory;
  },
) => {
  const width = contentWidth(doc);
  drawCompanyHeader(doc, company, companyLogo);
  drawTitleBlock(doc, title, letterDate, width);
  drawRecipientBlock(doc, employee, width);
  drawSubjectLine(
    doc,
    type === "experience" ? "Experience certificate" : "Bonus notification",
    width,
  );

  doc.font("Helvetica").fontSize(9.5).fillColor(BRAND.body);
  doc.text(`Dear ${employee.name},`, PAGE_MARGIN, doc.y, { width });
  doc.moveDown(0.45);

  if (type === "experience") {
    doc.text(
      `This is to certify that ${employee.name} (Employee Code: ${employee.employeeCode}) was employed with us as ${employee.designation || "an employee"}${employee.department ? ` in the ${employee.department} department` : ""} from ${formatDate(employee.joiningDate)} to ${formatDate(lastWorkingDate!)}.`,
      { width, lineGap: 4, align: "justify" },
    );
    doc.moveDown(0.5);
    drawSectionHeading(doc, "Employment record", width);
    drawDetailRow(doc, "Employee name", employee.name, width, true);
    drawDetailRow(doc, "Employee code", employee.employeeCode, width, true);
    drawDetailRow(
      doc,
      "Designation",
      employee.designation || "Not specified",
      width,
    );
    drawDetailRow(
      doc,
      "Department",
      employee.department || "Not specified",
      width,
    );
    drawDetailRow(
      doc,
      "Joining date",
      formatDate(employee.joiningDate),
      width,
      true,
    );
    drawDetailRow(
      doc,
      "Last working date",
      formatDate(lastWorkingDate!),
      width,
      true,
    );
    ensurePageSpace(doc, 60);
    doc.moveDown(0.7);
    doc.font("Helvetica").fontSize(9.5).fillColor(BRAND.body);
    doc.text(
      "We thank them for their contribution and wish them success in their future endeavors. This certificate is issued upon the employee's request for official purposes.",
      { width, lineGap: 4, align: "justify" },
    );
  } else {
    doc.text(
      "This letter confirms the bonus amount recorded for you by Human Resources.",
      { width, lineGap: 4, align: "justify" },
    );
    doc.moveDown(0.5);
    drawSectionHeading(doc, "Bonus details", width);
    drawDetailRow(doc, "Employee name", employee.name, width, true);
    drawDetailRow(doc, "Employee code", employee.employeeCode, width, true);
    if (employee.designation) {
      drawDetailRow(doc, "Designation", employee.designation, width);
    }
    if (employee.department) {
      drawDetailRow(doc, "Department", employee.department, width);
    }
    drawDetailRow(doc, "Bonus amount", formatMoney(bonusAmount!), width, true);
    ensurePageSpace(doc, 60);
    doc.moveDown(0.7);
    doc.font("Helvetica").fontSize(9.5).fillColor(BRAND.body);
    doc.text(
      "Please contact Human Resources if you have any questions about this notification.",
      { width, lineGap: 4 },
    );
  }

  drawLetterSignatory(doc, company.name, signatory, letterDate, width);
};

export const buildEmployeeLetterPdf = ({
  title,
  type,
  employeeCode,
  companyName,
  companyTagline,
  companyAddress,
  companyEmail,
  companyPhone,
  companyLogo,
  content,
  letterhead = "company",
  employee,
  letterDate = new Date(),
  salary,
  holidays = [],
  signatory,
  lastWorkingDate,
  bonusAmount,
}: {
  title: string;
  type?: EmployeeLetterType;
  employeeCode: string;
  companyName: string;
  companyTagline?: string;
  companyAddress?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyLogo?: Buffer;
  content: string;
  letterhead?: EmployeeLetterhead;
  employee?: EmployeeLetterProfile;
  letterDate?: Date;
  salary?: EmployeeLetterSalary;
  holidays?: EmployeeLetterHoliday[];
  signatory?: EmployeeLetterSignatory;
  lastWorkingDate?: string;
  bonusAmount?: number;
}): Promise<{ buffer: Buffer; filename: string }> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: {
        top: PAGE_MARGIN,
        bottom: FOOTER_RESERVE,
        left: PAGE_MARGIN,
        right: PAGE_MARGIN,
      },
      bufferPages: true,
      info: { Title: title, Author: companyName },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => {
      const safeTitle = title.replace(/[^\w.-]+/g, "_");
      resolve({
        buffer: Buffer.concat(chunks),
        filename: `${safeTitle}-${employeeCode.replace(/[^\w.-]+/g, "_")}.pdf`,
      });
    });
    doc.on("error", reject);

    if (type === "joining" && employee && salary && signatory) {
      buildAppointmentPdf(doc, {
        employee,
        company: {
          name: companyName,
          tagline: companyTagline,
          address: companyAddress,
          email: companyEmail,
          phone: companyPhone,
        },
        companyLogo,
        letterDate,
        salary,
        holidays,
        signatory,
        letterhead,
      });
    } else if (
      type === "experience" &&
      employee &&
      lastWorkingDate &&
      signatory
    ) {
      buildStandardEmployeeLetterPdf(doc, {
        type,
        title,
        employee,
        company: {
          name: companyName,
          tagline: companyTagline,
          address: companyAddress,
          email: companyEmail,
          phone: companyPhone,
        },
        companyLogo,
        letterDate,
        lastWorkingDate,
        signatory,
      });
    } else if (
      type === "bonus" &&
      employee &&
      bonusAmount !== undefined &&
      signatory
    ) {
      buildStandardEmployeeLetterPdf(doc, {
        type,
        title,
        employee,
        company: {
          name: companyName,
          tagline: companyTagline,
          address: companyAddress,
          email: companyEmail,
          phone: companyPhone,
        },
        companyLogo,
        letterDate,
        bonusAmount,
        signatory,
      });
    } else {
      drawCompanyHeader(
        doc,
        {
          name: companyName,
          tagline: companyTagline,
          address: companyAddress,
          email: companyEmail,
          phone: companyPhone,
        },
        companyLogo,
      );
      drawTitleBlock(doc, title, letterDate, contentWidth(doc));
      doc.font("Helvetica").fontSize(10).fillColor(BRAND.body);
      doc.text(content, { lineGap: 5 });
    }

    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      drawPageFooter(doc, companyName, index - range.start + 1, range.count);
    }

    doc.end();
  });
