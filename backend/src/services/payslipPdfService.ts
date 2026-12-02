import { existsSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { randomBytes } from "node:crypto";
import {
  defaultPayslipTemplate,
  normalizePayslipFooterNote,
} from "./payslipTemplateService";
import Tenant from "../models/Tenant";
import { downloadCompanyLogo } from "./companyLogoService";

const money = (amount, currency) =>
  `${currency} ${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const numberToIndianWords = (value: number): string => {
  const smallNumbers = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
  ];
  const tens = [
    "",
    "",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
  ];
  const scales: Array<[number, string]> = [
    [10000000, "crore"],
    [100000, "lakh"],
    [1000, "thousand"],
  ];
  if (value < 20) return smallNumbers[value];
  if (value < 100)
    return `${tens[Math.floor(value / 10)]}${value % 10 ? `-${smallNumbers[value % 10]}` : ""}`;
  if (value < 1000)
    return `${smallNumbers[Math.floor(value / 100)]} hundred${value % 100 ? ` ${numberToIndianWords(value % 100)}` : ""}`;
  const scale = scales.find(([amount]) => value >= amount);
  if (!scale) return "";
  const [amount, name] = scale;
  const remainder = value % amount;
  return `${numberToIndianWords(Math.floor(value / amount))} ${name}${remainder ? ` ${numberToIndianWords(remainder)}` : ""}`;
};

const amountInWords = (amount, currency) => {
  const totalPaise = Math.round(Number(amount || 0) * 100);
  const whole = Math.floor(Math.abs(totalPaise) / 100);
  const paise = Math.abs(totalPaise) % 100;
  const unit = currency === "INR" ? "Rupees" : currency;
  const subunit = currency === "INR" ? "Paise" : "Minor units";
  return `${totalPaise < 0 ? "Minus " : ""}${unit} ${numberToIndianWords(whole)}${paise ? ` and ${numberToIndianWords(paise)} ${subunit}` : ""} only`;
};

const periodLabel = (payrollRun) => {
  if (
    !payrollRun ||
    typeof payrollRun === "string" ||
    !payrollRun.month ||
    !payrollRun.year
  )
    return "Payroll period";
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(new Date(payrollRun.year, payrollRun.month - 1, 1));
};

type PayslipPdfResult = { buffer: Buffer; filename: string };
type PayslipPdfOptions = { payslip: any; template: any; userPassword: string };

const logoDirectory = path.resolve(__dirname, "../../../eagaleye/public/logo");

const resolveLogoPath = (logoUrl: unknown) => {
  if (
    typeof logoUrl !== "string" ||
    !/^\/logo\/[\w.-]+\.(?:png|jpe?g)$/i.test(logoUrl)
  ) {
    return null;
  }
  const fileName = logoUrl.slice("/logo/".length);
  const candidate = path.resolve(logoDirectory, fileName);
  return candidate.startsWith(`${logoDirectory}${path.sep}`) &&
    existsSync(candidate)
    ? candidate
    : null;
};

const truncateText = (doc, value, width) => {
  let text = String(value ?? "");
  if (doc.widthOfString(text) <= width) return text;
  while (text.length > 1 && doc.widthOfString(`${text}…`) > width) {
    text = text.slice(0, -1);
  }
  return `${text}…`;
};

const drawLabelValue = (
  doc,
  label,
  value,
  x,
  y,
  width,
  options: { fontSize?: number; bold?: boolean } = {},
) => {
  const { fontSize = 8, bold = false } = options;
  const labelWidth = width * 0.42;
  const valueWidth = width - labelWidth;
  doc.font("Helvetica").fontSize(fontSize).fillColor("#66746b");
  doc.text(truncateText(doc, label, labelWidth - 4), x, y, {
    width: labelWidth,
    lineBreak: false,
  });
  doc
    .font(bold ? "Helvetica-Bold" : "Helvetica")
    .fontSize(fontSize)
    .fillColor("#183752");
  doc.text(truncateText(doc, value, valueWidth - 4), x + labelWidth, y, {
    width: valueWidth,
    lineBreak: false,
  });
};

const drawAmountRow = (
  doc,
  x,
  y,
  width,
  label,
  value,
  currency,
  options: { bold?: boolean } = {},
) => {
  const { bold = false } = options;
  const font = bold ? "Helvetica-Bold" : "Helvetica";
  const labelWidth = width * 0.58;
  const valueWidth = width - labelWidth;
  doc
    .font(font)
    .fontSize(8)
    .fillColor(bold ? "#183752" : "#59685e");
  doc.text(truncateText(doc, label, labelWidth - 4), x, y, {
    width: labelWidth,
    lineBreak: false,
  });
  doc.font(font).fontSize(8).fillColor("#183752");
  doc.text(money(value, currency), x + labelWidth, y, {
    width: valueWidth,
    align: "right",
    lineBreak: false,
  });
};

const drawMoneyTable = (
  doc,
  x,
  y,
  width,
  title,
  rows,
  totalLabel,
  totalValue,
  headerColor,
  currency,
) => {
  const height = 132;
  doc.roundedRect(x, y, width, height, 8).fill("#ffffff");
  doc.roundedRect(x, y, width, 25, 8).fill(headerColor);
  doc.rect(x, y + 17, width, 8).fill(headerColor);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8);
  doc.text(title.toUpperCase(), x + 12, y + 9, {
    width: width - 24,
    lineBreak: false,
  });

  rows.forEach(([label, amount], index) => {
    drawAmountRow(
      doc,
      x + 12,
      y + 35 + index * 15,
      width - 24,
      label,
      amount,
      currency,
    );
  });

  doc
    .moveTo(x + 12, y + 102)
    .lineTo(x + width - 12, y + 102)
    .strokeColor("#dce5de")
    .lineWidth(0.8)
    .stroke();
  drawAmountRow(
    doc,
    x + 12,
    y + 110,
    width - 24,
    totalLabel,
    totalValue,
    currency,
    { bold: true },
  );
  doc
    .roundedRect(x, y, width, height, 8)
    .lineWidth(0.7)
    .strokeColor("#dce5de")
    .stroke();
};

const leaveTypeName = (leaveType) =>
  leaveType &&
  typeof leaveType === "object" &&
  typeof leaveType.name === "string"
    ? leaveType.name
    : "Leave";

export const buildPayslipPdf = async ({
  payslip,
  template,
  userPassword,
}: PayslipPdfOptions): Promise<PayslipPdfResult> => {
  const tenant = payslip.tenantId
    ? await Tenant.findById(payslip.tenantId)
        .select("name tagline address email phone logoPath")
        .lean()
    : null;
  const look = {
    ...defaultPayslipTemplate,
    ...(template?.toObject?.() ?? template ?? {}),
    ...(tenant && {
      companyName: tenant.name,
      companyTagline: tenant.tagline ?? "",
      companyAddress: tenant.address ?? "",
      companyEmail: tenant.email ?? "",
      companyPhone: tenant.phone ?? "",
      logoUrl: "",
    }),
  };
  const footerNote = normalizePayslipFooterNote(look.footerNote);
  const headerColor = look.headerColor || "#183752";
  const accentColor = look.accentColor || "#06b6d4";
  const localLogoPath = resolveLogoPath(look.logoUrl);
  const logo = tenant
    ? tenant.logoPath
      ? await downloadCompanyLogo(tenant.logoPath)
      : null
    : localLogoPath ?? resolveLogoPath(defaultPayslipTemplate.logoUrl);
  const employee =
    payslip.employeeId && typeof payslip.employeeId === "object"
      ? payslip.employeeId
      : {};
  const payrollRun =
    payslip.payrollRunId && typeof payslip.payrollRunId === "object"
      ? payslip.payrollRunId
      : {};
  const earnings = payslip.earnings || {};
  const deductions = payslip.deductions || {};
  const leaveBalances = Array.isArray(payslip.leaveBalances)
    ? payslip.leaveBalances
    : [];
  const leaveTotals = leaveBalances.reduce(
    (totals, balance) => ({
      allotted: totals.allotted + Number(balance.allotted || 0),
      carryForwarded:
        totals.carryForwarded + Number(balance.carryForwarded || 0),
      used: totals.used + Number(balance.used || 0),
      remaining: totals.remaining + Number(balance.remaining || 0),
    }),
    { allotted: 0, carryForwarded: 0, used: 0, remaining: 0 },
  );
  const filenamePeriod = periodLabel(payslip.payrollRunId).replace(/\s+/g, "-");
  const employeeName = employee.name || "Employee";
  const pageMargin = 32;

  return new Promise<PayslipPdfResult>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: pageMargin,
      pdfVersion: "1.7ext3",
      userPassword,
      ownerPassword: randomBytes(32).toString("hex"),
      info: { Title: `${look.documentTitle} · ${employeeName}` },
    });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () =>
      resolve({
        buffer: Buffer.concat(chunks),
        filename:
          `${look.documentTitle}-${employeeName}-${filenamePeriod}.pdf`.replace(
            /[^\w.\-]+/g,
            "_",
          ),
      }),
    );
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const contentX = pageMargin;
    const contentWidth = pageWidth - pageMargin * 2;
    const period = periodLabel(payslip.payrollRunId);

    doc.rect(contentX, 26, contentWidth, 94).fill(headerColor);
    doc.rect(contentX, 120, contentWidth, 4).fill(accentColor);
    if (logo) doc.image(logo, contentX + 14, 47, { fit: [50, 50] });

    const companyX = contentX + (logo ? 76 : 16);
    const companyWidth = 250;
    doc.font("Helvetica-Bold").fontSize(18).fillColor("#ffffff");
    doc.text(truncateText(doc, look.companyName, companyWidth), companyX, 48, {
      width: companyWidth,
      lineBreak: false,
    });
    if (look.companyTagline) {
      doc.font("Helvetica").fontSize(8).fillColor("#e8f1e9");
      doc.text(
        truncateText(doc, look.companyTagline, companyWidth),
        companyX,
        73,
        { width: companyWidth, lineBreak: false },
      );
    }
    if (look.companyAddress) {
      doc.font("Helvetica").fontSize(7).fillColor("#e8f1e9");
      doc.text(
        truncateText(doc, look.companyAddress, companyWidth),
        companyX,
        88,
        { width: companyWidth, lineBreak: false },
      );
    }

    const titleX = pageWidth - pageMargin - 176;
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff");
    doc.text(
      truncateText(doc, look.documentTitle.toUpperCase(), 176),
      titleX,
      47,
      { width: 176, align: "right", lineBreak: false },
    );
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#ffffff");
    doc.text(period, titleX, 64, {
      width: 176,
      align: "right",
      lineBreak: false,
    });
    doc.font("Helvetica").fontSize(7).fillColor("#e8f1e9");
    doc.text(
      `Issued ${new Date(payslip.createdAt).toLocaleDateString("en-IN")}`,
      titleX,
      85,
      { width: 176, align: "right", lineBreak: false },
    );

    const employeeY = 138;
    const employeeHeight = 82;
    doc
      .roundedRect(contentX, employeeY, contentWidth, employeeHeight, 8)
      .fill("#ffffff");
    doc
      .roundedRect(contentX, employeeY, contentWidth, employeeHeight, 8)
      .lineWidth(0.8)
      .strokeColor("#dce5de")
      .stroke();
    const employeeInfoX = contentX + 14;
    const splitX = contentX + 330;
    doc.font("Helvetica-Bold").fontSize(7).fillColor("#0e7490");
    doc.text("EMPLOYEE DETAILS", employeeInfoX, employeeY + 12, {
      lineBreak: false,
    });
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#183752");
    doc.text(
      truncateText(doc, employeeName, 285),
      employeeInfoX,
      employeeY + 25,
      { width: 285, lineBreak: false },
    );
    const employeeCode =
      look.showEmployeeCode && employee.employeeCode
        ? `Employee no. ${employee.employeeCode}`
        : "";
    const designation = employee.designationId?.title || "";
    const department = employee.departmentId?.name || "";
    const roleLine = [employeeCode, designation, department]
      .filter(Boolean)
      .join(" · ");
    doc.font("Helvetica").fontSize(7).fillColor("#59685e");
    doc.text(truncateText(doc, roleLine, 285), employeeInfoX, employeeY + 45, {
      width: 285,
      lineBreak: false,
    });

    doc
      .moveTo(splitX, employeeY + 10)
      .lineTo(splitX, employeeY + employeeHeight - 10)
      .strokeColor("#dce5de")
      .lineWidth(0.8)
      .stroke();
    const detailX = splitX + 12;
    const detailWidth = contentX + contentWidth - detailX - 12;
    let detailY = employeeY + 20;
    if (employee.pfUan) {
      drawLabelValue(doc, "UAN", employee.pfUan, detailX, detailY, detailWidth);
      detailY += 17;
    }
    if (employee.esicNumber) {
      drawLabelValue(
        doc,
        "ESI number",
        employee.esicNumber,
        detailX,
        detailY,
        detailWidth,
      );
      detailY += 17;
    }
    if (payslip.employerContributions?.pf !== undefined) {
      drawLabelValue(
        doc,
        "Employer PF",
        money(payslip.employerContributions.pf, look.currency),
        detailX,
        detailY,
        detailWidth,
      );
    }

    const tableY = 232;
    const tableGap = 12;
    const tableWidth = (contentWidth - tableGap) / 2;
    const earningsRows = [
      ["Basic salary", earnings.basic || 0],
      ["House rent allowance", earnings.hra || 0],
      ["Conveyance allowance", earnings.conveyance || 0],
      ["Special allowance", earnings.specialAllowance || 0],
    ];
    const deductionRows = [
      ["Employee PF", deductions.pf || 0],
      ["ESI", deductions.esi || 0],
      ["Professional tax", deductions.pt || 0],
    ];
    drawMoneyTable(
      doc,
      contentX,
      tableY,
      tableWidth,
      "Earnings",
      earningsRows,
      "Gross salary",
      payslip.grossSalary,
      headerColor,
      look.currency,
    );
    drawMoneyTable(
      doc,
      contentX + tableWidth + tableGap,
      tableY,
      tableWidth,
      "Deductions",
      deductionRows,
      "Total deductions",
      payslip.totalDeductions,
      headerColor,
      look.currency,
    );

    const netY = 378;
    doc.roundedRect(contentX, netY, contentWidth, 56, 8).fill(headerColor);
    doc.rect(contentX, netY + 8, 4, 40).fill(accentColor);
    doc.font("Helvetica-Bold").fontSize(8).fillColor(accentColor);
    doc.text("IN-HAND SALARY", contentX + 16, netY + 12, { lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(18).fillColor("#ffffff");
    doc.text(
      money(payslip.netSalary, look.currency),
      contentX + 16,
      netY + 26,
      { lineBreak: false },
    );
    doc.font("Helvetica").fontSize(8).fillColor("#e8f1e9");
    doc.text(period, contentX + contentWidth - 150, netY + 24, {
      width: 132,
      align: "right",
      lineBreak: false,
    });

    let leaveY = 450;
    if (look.showAttendance) {
      const attendanceY = 450;
      const attendanceHeight = 66;
      doc
        .roundedRect(contentX, attendanceY, contentWidth, attendanceHeight, 8)
        .fill("#ffffff");
      doc
        .roundedRect(contentX, attendanceY, contentWidth, attendanceHeight, 8)
        .lineWidth(0.8)
        .strokeColor("#dce5de")
        .stroke();
      doc.font("Helvetica-Bold").fontSize(7).fillColor("#0e7490");
      doc.text("ATTENDANCE SUMMARY", contentX + 12, attendanceY + 10, {
        lineBreak: false,
      });
      const items = [
        ["Present", payslip.presentDays],
        ["Absent", payslip.absentDays],
        ["Leave taken", payslip.leaveDays],
        ["Loss of pay", payslip.lopDays],
        ["Overtime hrs", payslip.overtimeHours],
      ];
      const itemWidth = (contentWidth - 24) / items.length;
      items.forEach(([label, value], index) => {
        const x = contentX + 12 + index * itemWidth;
        doc.font("Helvetica").fontSize(7).fillColor("#66746b");
        doc.text(label, x, attendanceY + 27, {
          width: itemWidth - 4,
          lineBreak: false,
        });
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#183752");
        doc.text(String(value ?? 0), x, attendanceY + 39, {
          width: itemWidth - 4,
          lineBreak: false,
        });
      });
      leaveY = attendanceY + attendanceHeight + 13;
    }

    doc.font("Helvetica-Bold").fontSize(8).fillColor("#0e7490");
    doc.text(
      `LEAVE OVERVIEW · ${payrollRun.year || "PAYROLL YEAR"}`,
      contentX + 2,
      leaveY,
      { lineBreak: false },
    );
    const leaveStatsY = leaveY + 16;
    const leaveStats = [
      ["Leave taken this month", `${Number(payslip.leaveDays || 0)} days`],
      ["Yearly entitlement", `${leaveTotals.allotted} days`],
      ["Carried forward", `${leaveTotals.carryForwarded} days`],
      ["Used this year", `${leaveTotals.used} days`],
      ["Available balance", `${leaveTotals.remaining} days`],
    ];
    const statWidth = contentWidth / leaveStats.length;
    leaveStats.forEach(([label, value], index) => {
      const x = contentX + index * statWidth;
      doc.roundedRect(x + 2, leaveStatsY, statWidth - 5, 37, 5).fill("#f1f7fa");
      doc.font("Helvetica").fontSize(6.5).fillColor("#66746b");
      doc.text(
        truncateText(doc, label, statWidth - 16),
        x + 8,
        leaveStatsY + 7,
        { width: statWidth - 16, lineBreak: false },
      );
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#183752");
      doc.text(String(value), x + 8, leaveStatsY + 20, {
        width: statWidth - 16,
        lineBreak: false,
      });
    });

    if (leaveBalances.length) {
      const detailsY = leaveStatsY + 45;
      const detailColumnWidth = contentWidth / 2;
      leaveBalances.slice(0, 8).forEach((balance, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        const x = contentX + column * detailColumnWidth;
        const y = detailsY + row * 13;
        const label = leaveTypeName(balance.leaveTypeId);
        const carried = Number(balance.carryForwarded || 0);
        const value = `${Number(balance.used || 0)} used${carried > 0 ? ` · ${carried} carried` : ""} · ${Number(balance.remaining || 0)} left`;
        doc.font("Helvetica").fontSize(6.5).fillColor("#59685e");
        doc.text(truncateText(doc, label, detailColumnWidth * 0.48), x + 4, y, {
          width: detailColumnWidth * 0.48,
          lineBreak: false,
        });
        doc.text(value, x + detailColumnWidth * 0.49, y, {
          width: detailColumnWidth * 0.48,
          align: "right",
          lineBreak: false,
        });
      });
      if (leaveBalances.length > 8) {
        const moreY = detailsY + 4 * 13;
        doc.font("Helvetica-Oblique").fontSize(6).fillColor("#66746b");
        doc.text(
          `${leaveBalances.length - 8} more leave type(s) included in the totals above`,
          contentX + 4,
          moreY,
          { lineBreak: false },
        );
      }
    } else {
      doc.font("Helvetica").fontSize(7).fillColor("#66746b");
      doc.text(
        "No yearly leave balance has been configured for this payroll period.",
        contentX + 4,
        leaveStatsY + 45,
        { lineBreak: false },
      );
    }

    const leaveDetailRows = Math.ceil(Math.min(leaveBalances.length, 8) / 2);
    const moreLeaveTypes = leaveBalances.length > 8;
    const wordsY = leaveBalances.length
      ? leaveStatsY + 45 + leaveDetailRows * 13 + (moreLeaveTypes ? 13 : 0) + 8
      : leaveStatsY + 63;
    const amountWordsHeight = 30;
    doc
      .roundedRect(contentX, wordsY, contentWidth, amountWordsHeight, 5)
      .fill("#f1f7fa");
    doc
      .roundedRect(contentX, wordsY, contentWidth, amountWordsHeight, 5)
      .lineWidth(0.7)
      .strokeColor("#a5f3fc")
      .stroke();
    doc.font("Helvetica-Bold").fontSize(6).fillColor("#0e7490");
    doc.text("AMOUNT IN WORDS", contentX + 8, wordsY + 5, { lineBreak: false });
    doc.font("Helvetica").fontSize(7).fillColor("#183752");
    doc.text(
      truncateText(
        doc,
        amountInWords(payslip.netSalary, look.currency),
        contentWidth - 16,
      ),
      contentX + 8,
      wordsY + 16,
      { width: contentWidth - 16, lineBreak: false },
    );

    const contact = [look.companyEmail, look.companyPhone]
      .filter(Boolean)
      .join("  ·  ");
    doc
      .moveTo(contentX, pageHeight - 62)
      .lineTo(contentX + contentWidth, pageHeight - 62)
      .strokeColor("#dce5de")
      .lineWidth(0.7)
      .stroke();
    if (footerNote) {
      doc.font("Helvetica").fontSize(6.5).fillColor("#66746b");
      doc.text(
        truncateText(doc, footerNote, contentWidth - 12),
        contentX + 6,
        pageHeight - 52,
        { width: contentWidth - 12, align: "center", lineBreak: false },
      );
    }
    if (contact) {
      doc.font("Helvetica").fontSize(6.5).fillColor("#66746b");
      doc.text(
        truncateText(doc, contact, contentWidth - 12),
        contentX + 6,
        pageHeight - 40,
        { width: contentWidth - 12, align: "center", lineBreak: false },
      );
    }

    doc
      .rect(22, 20, pageWidth - 44, pageHeight - 40)
      .lineWidth(0.7)
      .strokeColor("#dce5de")
      .stroke();
    doc.end();
  });
};
