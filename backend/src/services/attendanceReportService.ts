import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import PayrollRun from "../models/PayrollRun";
import Payslip from "../models/Payslip";
import { buildPayslipPdf } from "./payslipPdfService";
import { getOrCreatePayslipTemplate } from "./payslipTemplateService";
import { getPayslipPassword } from "./payslipSecurityService";
import { renderBrandedEmail, renderDetailRows } from "../utils/emailLayout";
import { ATTENDANCE_LATE_GRACE_MINUTES } from "../utils/attendanceCalculations";
import { sendEmail } from "./emailService";

const reportTimeZone = "Asia/Kolkata";
const dayMilliseconds = 24 * 60 * 60 * 1000;

type AttendanceReportPeriod = {
  kind: "weekly" | "monthly";
  start: Date;
  endExclusive: Date;
  payslipMonth?: number;
  payslipYear?: number;
};

const getCalendarParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: reportTimeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
};

const istMidnight = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day) - 330 * 60 * 1000);

const getPreviousWeekPeriod = (): AttendanceReportPeriod => {
  const today = getCalendarParts(new Date());
  const utcDate = new Date(Date.UTC(today.year, today.month - 1, today.day));
  const daysSinceMonday = (utcDate.getUTCDay() + 6) % 7;
  const thisMonday = new Date(
    utcDate.getTime() - daysSinceMonday * dayMilliseconds,
  );
  const previousMonday = new Date(thisMonday.getTime() - 7 * dayMilliseconds);
  return {
    kind: "weekly",
    start: istMidnight(
      previousMonday.getUTCFullYear(),
      previousMonday.getUTCMonth() + 1,
      previousMonday.getUTCDate(),
    ),
    endExclusive: istMidnight(
      thisMonday.getUTCFullYear(),
      thisMonday.getUTCMonth() + 1,
      thisMonday.getUTCDate(),
    ),
  };
};

const getPreviousMonthPeriod = (): AttendanceReportPeriod => {
  const today = getCalendarParts(new Date());
  const currentMonth = new Date(Date.UTC(today.year, today.month - 1, 1));
  const previousMonth = new Date(Date.UTC(today.year, today.month - 2, 1));
  return {
    kind: "monthly",
    start: istMidnight(
      previousMonth.getUTCFullYear(),
      previousMonth.getUTCMonth() + 1,
      1,
    ),
    endExclusive: istMidnight(
      currentMonth.getUTCFullYear(),
      currentMonth.getUTCMonth() + 1,
      1,
    ),
    payslipMonth: previousMonth.getUTCMonth() + 1,
    payslipYear: previousMonth.getUTCFullYear(),
  };
};

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: reportTimeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);

const formatTime = (date?: Date) =>
  date
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: reportTimeZone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(date)
    : "";

const formatHours = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

const csvCell = (value: string | number) => {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getLateMinutes = (record, shift) => {
  if (
    typeof record.lateMinutes === "number" &&
    (record.lateMinutes > 0 || record.status !== "LATE")
  ) {
    return record.lateMinutes;
  }
  if (!record.punchInTime || record.status !== "LATE" || !shift?.startTime)
    return 0;
  const [shiftHour, shiftMinute] = shift.startTime.split(":").map(Number);
  if (!Number.isFinite(shiftHour) || !Number.isFinite(shiftMinute)) return 0;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: reportTimeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(record.punchInTime);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return Math.max(
    0,
    hour * 60 +
      minute -
      (shiftHour * 60 + shiftMinute + ATTENDANCE_LATE_GRACE_MINUTES),
  );
};

const getPayslipAttachment = async (tenantId, employeeId, month, year) => {
  type PayslipEmployee = {
    name: string;
    employeeCode: string;
    email?: string;
    dateOfBirth?: Date;
    departmentId?: { name: string };
    designationId?: { title: string };
  };
  const payrollRuns = await PayrollRun.find({
    tenantId,
    month,
    year,
    isActive: true,
    status: { $in: ["APPROVED", "LOCKED", "PAID"] },
  }).select("_id");
  if (payrollRuns.length === 0) return null;
  const payrollRunIds = payrollRuns.map((run) => run._id);
  const payslip = await Payslip.findOne({
    tenantId,
    employeeId,
    payrollRunId: { $in: payrollRunIds },
    isActive: true,
  })
    .sort({ createdAt: -1 })
    .populate("payrollRunId", "month year")
    .populate<{ employeeId: PayslipEmployee }>({
      path: "employeeId",
      select: "name employeeCode email dateOfBirth",
      populate: [
        { path: "departmentId", select: "name" },
        { path: "designationId", select: "title" },
      ],
    });
  if (!payslip) return null;
  const employee = payslip.employeeId;
  if (!employee || typeof employee === "string" || !employee.dateOfBirth)
    return null;
  const template = await getOrCreatePayslipTemplate(tenantId);
  const pdf = await buildPayslipPdf({
    payslip: payslip.toObject(),
    template,
    userPassword: getPayslipPassword(employee.dateOfBirth),
  });
  return {
    filename: `payslip-${year}-${String(month).padStart(2, "0")}.pdf`,
    content: pdf.buffer,
    contentType: "application/pdf",
  };
};

const sendReportToEmployee = async (
  employee,
  period: AttendanceReportPeriod,
) => {
  const records = await AttendanceRecord.find({
    tenantId: employee.tenantId,
    employeeId: employee._id,
    date: { $gte: period.start, $lt: period.endExclusive },
  })
    .sort({ date: 1, punchInTime: 1 })
    .lean();
  const shift =
    employee.shiftId && typeof employee.shiftId === "object"
      ? employee.shiftId
      : null;
  const lateMinutes = records.reduce(
    (sum, record) => sum + getLateMinutes(record, shift),
    0,
  );
  const overtimeMinutes = records.reduce(
    (sum, record) => sum + (record.overtimeMinutes || 0),
    0,
  );
  const workingMinutes = records.reduce(
    (sum, record) => sum + Math.round((record.workingHours || 0) * 60),
    0,
  );
  const periodStart = formatDate(period.start);
  const periodEnd = formatDate(new Date(period.endExclusive.getTime() - 1));
  const rows = [
    [
      "Date",
      "Status",
      "Punch in",
      "Punch out",
      "Working hours",
      "Overtime",
      "Late time",
    ],
    ...records.map((record) => [
      formatDate(new Date(record.date)),
      record.status,
      formatTime(record.punchInTime),
      formatTime(record.punchOutTime),
      record.workingHours?.toFixed(2) ?? "",
      formatHours(record.overtimeMinutes || 0),
      formatHours(getLateMinutes(record, shift)),
    ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const attachments: {
    filename: string;
    content: Buffer;
    contentType: string;
  }[] = [
    {
      filename: `attendance-${employee.employeeCode}-${period.kind}-${periodStart.replace(/\s+/g, "-")}.csv`,
      content: Buffer.from(csv, "utf8"),
      contentType: "text/csv; charset=utf-8",
    },
  ];
  let payslipIncluded = false;
  let payslipError = false;
  if (period.kind === "monthly" && period.payslipMonth && period.payslipYear) {
    try {
      const payslip = await getPayslipAttachment(
        employee.tenantId,
        employee._id,
        period.payslipMonth,
        period.payslipYear,
      );
      if (payslip) {
        attachments.push(payslip);
        payslipIncluded = true;
      }
    } catch (error) {
      payslipError = true;
      console.error(
        `Unable to prepare monthly payslip for employee ${employee._id}:`,
        error,
      );
    }
  }

  const employeeName = escapeHtml(employee.name);
  const periodLabel = `${periodStart} to ${periodEnd}`;
  const payslipNote =
    period.kind === "monthly"
      ? payslipIncluded
        ? "The payslip for this period is attached as a PDF."
        : payslipError
          ? "The attendance report is attached, but the payslip could not be generated. Please check the employee portal."
          : "The payslip is not available yet. Please check the employee portal."
      : "";
  await sendEmail({
    to: employee.email.trim(),
    subject: `Hansaria Book ${period.kind} attendance report - ${periodLabel}`,
    text: `Hello ${employee.name},\n\nYour ${period.kind} attendance register for ${periodLabel} is attached. Total working time: ${formatHours(workingMinutes)}. Overtime: ${formatHours(overtimeMinutes)}. Late time: ${formatHours(lateMinutes)}.\n${payslipNote}`,
    html: renderBrandedEmail({
      eyebrow:
        period.kind === "monthly" ? "Monthly attendance" : "Weekly attendance",
      heading: "Your attendance register",
      preheader: `Attendance report for ${periodLabel}`,
      bodyHtml: [
        `<p style="margin:0 0 4px">Hello ${employeeName}, your ${period.kind} attendance register for <strong>${escapeHtml(periodLabel)}</strong> is attached.</p>`,
        renderDetailRows([
          { label: "Total working time", value: formatHours(workingMinutes) },
          { label: "Overtime", value: formatHours(overtimeMinutes) },
          { label: "Late time", value: formatHours(lateMinutes) },
        ]),
        payslipNote ? `<p style="margin:16px 0 0">${escapeHtml(payslipNote)}</p>` : "",
      ].join(""),
      footerHtml: "Hansaria Book · HR Team",
    }),
    attachments,
  });
};

export const sendAttendanceReports = async (period: AttendanceReportPeriod) => {
  const employees = await Employee.find({
    isActive: true,
    email: { $type: "string", $ne: "" },
  })
    .select("_id tenantId name employeeCode email shiftId")
    .populate("shiftId", "startTime gracePeriodMinutes")
    .lean();

  let sent = 0;
  for (const employee of employees) {
    if (!isValidEmailAddress(employee.email)) {
      console.warn(
        `Skipping attendance report for employee ${employee._id}: registered email is invalid`,
      );
      continue;
    }
    try {
      await sendReportToEmployee(employee, period);
      sent += 1;
    } catch (error) {
      console.error(
        `Unable to send ${period.kind} attendance report to employee ${employee._id}:`,
        error,
      );
    }
  }
  console.log(
    `Sent ${sent} ${period.kind} attendance reports to ${employees.length} active employees with registered emails.`,
  );
};

export const sendPreviousWeekAttendanceReports = () =>
  sendAttendanceReports(getPreviousWeekPeriod());
export const sendPreviousMonthAttendanceReports = () =>
  sendAttendanceReports(getPreviousMonthPeriod());
