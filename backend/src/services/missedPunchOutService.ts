import mongoose from "mongoose";
import AttendanceMissedPunchMonth from "../models/AttendanceMissedPunchMonth";
import AttendanceRecord from "../models/AttendanceRecord";
import EmailOutbox from "../models/EmailOutbox";
import Employee from "../models/Employee";
import LeaveBalance from "../models/LeaveBalance";
import LeaveType from "../models/LeaveType";
import Shift from "../models/Shift";
import {
  getIndiaBusinessDate,
  getIndiaCalendarDateParts,
  getIndiaCalendarMonthRange,
} from "../utils/businessTime";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import { escapeHtml } from "../utils/html";
import { renderBrandedEmail } from "../utils/emailLayout";
import {
  getIndiaAttendanceMonthKey,
  getMissedPunchOutAction,
  getMissedPunchOutCutoff,
} from "../utils/missedPunchOutRules";
import { isAttendancePeriodLocked } from "./attendanceLockService";
import { processPendingEmailOutbox } from "./emailOutboxService";

const dayMilliseconds = 24 * 60 * 60 * 1000;
const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "long",
  }).format(date);

const buildNotification = (
  employee: { name: string; email: string },
  date: Date,
  occurrence: number,
) => {
  const isAbsence = occurrence >= 3;
  const dateLabel = formatDate(date);
  const subject = isAbsence
    ? `Attendance warning: absent due to missed punch-out on ${dateLabel}`
    : `Warning: punch-out not recorded on ${dateLabel}`;
  const message = isAbsence
    ? `This is missed punch-out number ${occurrence} for this calendar month. Attendance for ${dateLabel} has been marked absent and one day has been deducted from your PL leave balance.`
    : `Our attendance record shows that you punched in on ${dateLabel} but did not punch out before the end of your shift. Please remember to punch out. This is your first missed punch-out warning for this month.`;
  return {
    subject,
    text: `Hello ${employee.name},\n\n${message}\n\nIf you believe this is incorrect, please contact your administrator.\n\nHansaria Book`,
    html: renderBrandedEmail({
      eyebrow: isAbsence ? "Attendance warning" : "Punch-out reminder",
      heading: isAbsence ? "Attendance marked absent" : "Punch-out not recorded",
      preheader: message,
      bodyHtml: [
        `<p style="margin:0 0 14px">Hello ${escapeHtml(employee.name)},</p>`,
        `<p style="margin:0 0 14px">${escapeHtml(message)}</p>`,
        `<p style="margin:0">If you believe this is incorrect, please contact your administrator.</p>`,
      ].join(""),
      footerHtml: "Hansaria Book · HR Team",
    }),
  };
};

const queueNotification = async (
  session: mongoose.ClientSession,
  tenantId: mongoose.Types.ObjectId,
  employee: { _id: mongoose.Types.ObjectId; name: string; email: string },
  record: { _id: mongoose.Types.ObjectId; date: Date },
  occurrence: number,
) => {
  if (!isValidEmailAddress(employee.email)) {
    console.warn(
      `Skipping missed punch-out email for employee ${employee._id}: registered email is invalid`,
    );
    return false;
  }
  const monthKey = getIndiaAttendanceMonthKey(record.date);
  const isFirstWarning = occurrence === 1;
  const dedupeKey = isFirstWarning
    ? `missed-punch-out-first-${monthKey}-${employee._id}`
    : `missed-punch-out-absence-${record._id}`;
  const message = buildNotification(employee, record.date, occurrence);
  const result = await EmailOutbox.updateOne(
    { tenantId, dedupeKey },
    {
      $setOnInsert: {
        tenantId,
        employeeId: employee._id,
        type: "MISSED_PUNCH_OUT_WARNING",
        dedupeKey,
        recipient: employee.email.trim().toLowerCase(),
        ...message,
        status: "PENDING",
        attempts: 0,
        nextAttemptAt: new Date(),
      },
    },
    { upsert: true, session },
  );
  return result.upsertedCount > 0;
};

const applyAbsentDeduction = async (
  session: mongoose.ClientSession,
  tenantId: mongoose.Types.ObjectId,
  employeeId: mongoose.Types.ObjectId,
  attendanceDate: Date,
) => {
  const leaveTypes = await LeaveType.find({
    tenantId,
    code: "PL",
    isActive: true,
  }).session(session);
  if (leaveTypes.length !== 1) {
    throw new Error(
      `Cannot deduct missed-punch-out leave: expected one active PL leave type for workspace ${tenantId}, found ${leaveTypes.length}`,
    );
  }
  const leaveType = leaveTypes[0];

  const { year } = getIndiaCalendarDateParts(attendanceDate);
  let balance = await LeaveBalance.findOne({
    tenantId,
    employeeId,
    leaveTypeId: leaveType._id,
    year,
  }).session(session);
  if (!balance) {
    [balance] = await LeaveBalance.create(
      [
        {
          tenantId,
          employeeId,
          leaveTypeId: leaveType._id,
          year,
          allotted: 0,
          carryForwarded: 0,
          used: 1,
          remaining: -1,
          isActive: true,
        },
      ],
      { session },
    );
  } else {
    if (!balance.isActive) {
      throw new Error(
        `Cannot deduct missed-punch-out leave: PL balance is inactive for employee ${employeeId}`,
      );
    }
    balance.used += 1;
    balance.remaining -= 1;
    await balance.save({ session });
  }
  return balance._id;
};

const processMissedRecord = async (
  tenantId: mongoose.Types.ObjectId,
  employee: { _id: mongoose.Types.ObjectId; name: string; email: string },
  record: {
    _id: mongoose.Types.ObjectId;
    date: Date;
  },
) => {
  const session = await mongoose.startSession();
  let processed = false;
  let notificationQueued = false;
  try {
    await session.withTransaction(async () => {
      processed = false;
      notificationQueued = false;
      const attendance = await AttendanceRecord.findOneAndUpdate(
        {
          _id: record._id,
          tenantId,
          punchInTime: { $exists: true },
          punchOutTime: null,
          missedPunchOutProcessedAt: { $exists: false },
          status: { $in: ["IN_PROGRESS", "LATE", "PRESENT"] },
        },
        { $set: { missedPunchOutProcessedAt: new Date() } },
        { new: true, session },
      );
      if (!attendance) return;

      const { year, month } = getIndiaCalendarDateParts(record.date);
      const monthCounter = await AttendanceMissedPunchMonth.findOneAndUpdate(
        { tenantId, employeeId: employee._id, year, month },
        {
          $inc: { missedPunchOutCount: 1 },
          $setOnInsert: { tenantId, employeeId: employee._id, year, month },
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: false,
          session,
        },
      );
      const occurrence = monthCounter.missedPunchOutCount;
      const action = getMissedPunchOutAction(occurrence);
      const processedAt = attendance.missedPunchOutProcessedAt ?? new Date();
      const autoAbsent = action === "ABSENT_AND_DEDUCT";
      if (autoAbsent) {
        const leaveBalanceId = await applyAbsentDeduction(
          session,
          tenantId,
          employee._id,
          record.date,
        );
        attendance.status = "ABSENT";
        attendance.missedPunchOutAutoAbsent = true;
        attendance.attendanceReason =
          `Missed punch-out number ${occurrence} this month`;
        attendance.missedPunchOutLeaveBalanceId = leaveBalanceId;
        attendance.missedPunchOutLeaveDeductedAt = processedAt;
      }
      attendance.missedPunchOutOccurrence = occurrence;
      await attendance.save({ session });

      if (action !== "NO_NOTICE") {
        notificationQueued = await queueNotification(
          session,
          tenantId,
          employee,
          record,
          occurrence,
        );
      }
      processed = true;
    });
  } finally {
    await session.endSession();
  }
  return { processed, notificationQueued };
};

export const processMissedPunchOuts = async (now = new Date()) => {
  const { year, month } = getIndiaCalendarDateParts(now);
  const previousMonthDate = new Date(Date.UTC(year, month - 2, 1));
  const previousMonthStart =
    getIndiaCalendarMonthRange(previousMonthDate).start;
  const { end: monthEnd } = getIndiaCalendarMonthRange(now);
  const today = getIndiaBusinessDate(now);
  const endDate = new Date(today.getTime() + dayMilliseconds);
  const records = await AttendanceRecord.find({
    date: {
      $gte: previousMonthStart,
      $lt: monthEnd < endDate ? monthEnd : endDate,
    },
    isActive: true,
    punchInTime: { $exists: true },
    punchOutTime: null,
    missedPunchOutProcessedAt: { $exists: false },
    status: { $in: ["IN_PROGRESS", "LATE", "PRESENT"] },
  })
    .sort({ employeeId: 1, date: 1, punchInTime: 1 })
    .select("_id tenantId employeeId date punchOutTime")
    .lean();
  if (!records.length) return { processed: 0, queued: 0 };

  const employeeIds = [
    ...new Set(records.map((record) => String(record.employeeId))),
  ];
  const employees = await Employee.find({
    _id: { $in: employeeIds },
    isActive: true,
    status: "ACTIVE",
  })
    .select("_id tenantId name email shiftId")
    .lean();
  const employeeById = new Map(
    employees.map((employee) => [String(employee._id), employee]),
  );
  const shiftIds = [
    ...new Set(
      employees
        .map((employee) => employee.shiftId)
        .filter(Boolean)
        .map(String),
    ),
  ];
  const shifts = await Shift.find({ _id: { $in: shiftIds } })
    .select("_id tenantId startTime endTime gracePeriodMinutes")
    .lean();
  const shiftById = new Map(
    shifts.map((shift) => [String(shift._id), shift]),
  );

  const lockedPeriodByKey = new Map<string, boolean>();
  let processed = 0;
  let queued = 0;
  for (const record of records) {
    const employeeId = String(record.employeeId);
    const employee = employeeById.get(employeeId);
    if (
      !employee ||
      String(employee.tenantId) !== String(record.tenantId)
    ) {
      continue;
    }

    if (record.punchOutTime) continue;
    const shift = employee.shiftId
      ? shiftById.get(String(employee.shiftId))
      : undefined;
    if (
      !shift ||
      String(shift.tenantId) !== String(record.tenantId) ||
      !shift.startTime ||
      !shift.endTime
    ) {
      console.warn(
        `Skipping missed punch-out evaluation for employee ${employeeId}: assigned shift is unavailable`,
      );
      continue;
    }
    if (
      now <
      getMissedPunchOutCutoff(record.date, {
        startTime: shift.startTime,
        endTime: shift.endTime,
        gracePeriodMinutes: shift.gracePeriodMinutes,
      })
    ) {
      continue;
    }

    const periodKey = `${record.tenantId}:${getIndiaAttendanceMonthKey(record.date)}`;
    let periodLocked = lockedPeriodByKey.get(periodKey);
    if (periodLocked === undefined) {
      periodLocked = await isAttendancePeriodLocked(record.tenantId, record.date);
      lockedPeriodByKey.set(periodKey, periodLocked);
      if (periodLocked) {
        console.warn(
          `Skipping missed punch-out processing for payroll-locked period ${periodKey}`,
        );
      }
    }
    if (periodLocked) continue;

    const result = await processMissedRecord(
      record.tenantId,
      employee,
      record,
    );
    if (result.processed) processed += 1;
    if (result.notificationQueued) queued += 1;
  }

  if (queued) {
    void processPendingEmailOutbox().catch((error) => {
      console.error("Unable to start missed punch-out email delivery:", error);
    });
  }
  return { processed, queued };
};
