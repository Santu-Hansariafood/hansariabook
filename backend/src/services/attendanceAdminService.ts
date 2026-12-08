import mongoose from "mongoose";
import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import LeaveBalance from "../models/LeaveBalance";
import LeaveRequest from "../models/LeaveRequest";
import Shift from "../models/Shift";
import {
  getIndiaBusinessDate,
  getIndiaCalendarDateParts,
} from "../utils/businessTime";
import { isIndiaSaturday } from "../utils/attendanceCalculations";
import {
  buildAttendanceEditFields,
  buildStationAttendanceFields,
  buildMonthlyAttendanceRows,
  readAbsentToPresentReason,
} from "./attendanceAdminRules";
import { recalculateMonthlySaturdayOvertime } from "./attendanceOvertimeService";
import { isValidDateOnly } from "../utils/holidayValidation";
import { assertAttendancePeriodIsEditable } from "./attendanceLockService";
import { assertPunchAllowed } from "../utils/nonWorkingDay";

export const updateAttendanceRecord = async (
  tenantId,
  recordId,
  updatedBy,
  input,
  employeeIds?: string[],
  userRole?: string,
) => {
  const record = await AttendanceRecord.findOne({
    _id: recordId,
    tenantId,
    ...(employeeIds && { employeeId: { $in: employeeIds } }),
  }).select("+punchInFaceImagePath +punchOutFaceImagePath");
  if (!record) {
    throw { statusCode: 404, message: "Attendance record not found" };
  }

  await assertAttendancePeriodIsEditable(tenantId, record.date);

  const employee = await Employee.findOne({
    _id: record.employeeId,
    tenantId,
  }).select("shiftId");
  const shift = employee?.shiftId
    ? await Shift.findOne({ _id: employee.shiftId, tenantId }).select(
        "startTime endTime gracePeriodMinutes breakMinutes",
      )
    : null;
  const fields = buildAttendanceEditFields(input, record.date, shift);
  const isAbsentToPresent =
    record.status === "ABSENT" && fields.status === "PRESENT";
  const reason = readAbsentToPresentReason(
    record.status,
    fields.status,
    userRole ?? "",
    input.reason,
  );
  if (
    input.reason !== undefined &&
    (typeof input.reason !== "string" ||
      input.reason.trim().length > 1000)
  ) {
    throw {
      statusCode: 400,
      message: "Attendance reason must be 1000 characters or fewer",
    };
  }
  const previousPunchInTime = record.punchInTime?.getTime();
  const previousPunchOutTime = record.punchOutTime?.getTime();
  const isStationEntry =
    record.punchInSource === "manual" ||
    record.punchOutSource === "manual" ||
    record.stationApprovalStatus === "PENDING" ||
    record.stationApprovalStatus === "APPROVED";

  const updateRecord = async (target: typeof record, session?) => {
    target.set(fields);
    if (previousPunchInTime !== fields.punchInTime?.getTime()) {
      target.punchInSource = fields.punchInTime ? "manual" : undefined;
    }
    if (previousPunchOutTime !== fields.punchOutTime?.getTime()) {
      target.punchOutSource = fields.punchOutTime ? "manual" : undefined;
    }
    if (isStationEntry) target.stationApprovalStatus = "PENDING";
    if (isAbsentToPresent) target.attendanceReason = reason;
    target.updatedBy = updatedBy;
    await target.save(session ? { session } : undefined);
  };

  const shouldRestoreLeave =
    isAbsentToPresent &&
    record.missedPunchOutAutoAbsent &&
    record.missedPunchOutLeaveBalanceId &&
    !record.missedPunchOutLeaveReversedAt;
  if (shouldRestoreLeave) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await AttendanceRecord.findOne({
          _id: record._id,
          tenantId,
          status: "ABSENT",
          ...(employeeIds && { employeeId: { $in: employeeIds } }),
        }).session(session);
        if (!current) {
          throw {
            statusCode: 409,
            message: "Attendance status changed while the correction was being saved",
          };
        }
        const balance = await LeaveBalance.findOneAndUpdate(
          {
            _id: current.missedPunchOutLeaveBalanceId,
            tenantId,
            employeeId: current.employeeId,
            year: getIndiaCalendarDateParts(current.date).year,
          },
          { $inc: { used: -1, remaining: 1 } },
          { new: true, session },
        );
        if (!balance) {
          throw {
            statusCode: 409,
            message: "The deducted paid-leave balance could not be restored",
          };
        }
        current.missedPunchOutLeaveReversedAt = new Date();
        await updateRecord(current, session);
        record.set(current.toObject());
      });
    } finally {
      await session.endSession();
    }
  } else {
    await updateRecord(record);
  }
  if (isIndiaSaturday(record.date) && shift?.startTime && shift?.endTime) {
    record.overtimeMinutes = await recalculateMonthlySaturdayOvertime(
      tenantId,
      record.employeeId,
      record.date,
      shift,
    );
  }
  return record.toObject();
};

const readStationDateRange = (value: unknown, allowFuture = false) => {
  if (!isValidDateOnly(value)) {
    throw { statusCode: 400, message: "A valid attendance date is required" };
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (!allowFuture && date > getIndiaBusinessDate()) {
    throw {
      statusCode: 400,
      message: "Station attendance cannot be entered for a future date",
    };
  }
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + 1);
  return { date, nextDate };
};

export const saveStationAttendanceEntry = async (
  tenantId,
  employeeId,
  dateValue,
  input,
  updatedBy,
) => {
  const { date } = readStationDateRange(dateValue);
  await assertPunchAllowed(tenantId, date);
  await assertAttendancePeriodIsEditable(
    tenantId,
    date,
    "Station attendance",
  );
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId,
    isActive: true,
  }).select("shiftId");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee not found" };
  }
  const existing = await AttendanceRecord.findOne({
    tenantId,
    employeeId,
    date,
  });
  if (existing && !existing.isActive) {
    throw {
      statusCode: 409,
      message: "Inactive attendance records cannot be changed at the station",
    };
  }
  if (
    existing &&
    [existing.punchInSource, existing.punchOutSource].some(
      (source) => source && source !== "manual",
    )
  ) {
    throw {
      statusCode: 409,
      message:
        "This date already has attendance from another source and cannot be changed at the station",
    };
  }
  const shift = employee.shiftId
    ? await Shift.findOne({ _id: employee.shiftId, tenantId }).select(
        "startTime endTime gracePeriodMinutes breakMinutes",
      )
    : null;
  const fields = buildStationAttendanceFields(
    input,
    date,
    shift,
    existing?.fineAmount ?? 0,
  );
  if (existing) {
    existing.set(fields);
    existing.punchInSource = "manual";
    existing.punchOutSource = fields.punchOutTime ? "manual" : undefined;
    existing.stationApprovalStatus = "PENDING";
    existing.updatedBy = updatedBy;
    await existing.save();
    if (isIndiaSaturday(date) && shift?.startTime && shift?.endTime) {
      existing.overtimeMinutes = await recalculateMonthlySaturdayOvertime(
        tenantId,
        employeeId,
        date,
        shift,
      );
    }
    return existing.toObject();
  }
  const created = await AttendanceRecord.create({
    tenantId,
    employeeId,
    date,
    ...fields,
    punchInSource: "manual",
    ...(fields.punchOutTime && { punchOutSource: "manual" }),
    stationApprovalStatus: "PENDING",
    isActive: true,
    createdBy: updatedBy,
    updatedBy,
  });
  if (isIndiaSaturday(date) && shift?.startTime && shift?.endTime) {
    created.overtimeMinutes = await recalculateMonthlySaturdayOvertime(
      tenantId,
      employeeId,
      date,
      shift,
    );
  }
  return created;
};

export const approveStationAttendance = async (
  tenantId,
  recordId,
  updatedBy,
  employeeIds?: string[],
) => {
  const record = await AttendanceRecord.findOne({
    _id: recordId,
    tenantId,
    isActive: true,
    ...(employeeIds && { employeeId: { $in: employeeIds } }),
  });
  if (!record) {
    throw { statusCode: 404, message: "Attendance record not found" };
  }
  await assertAttendancePeriodIsEditable(
    tenantId,
    record.date,
    "Station attendance",
  );
  if (
    record.stationApprovalStatus !== "PENDING" ||
    (record.punchInSource !== "manual" && record.punchOutSource !== "manual")
  ) {
    throw {
      statusCode: 409,
      message: "Only pending station attendance entries can be approved",
    };
  }
  record.stationApprovalStatus = "APPROVED";
  record.updatedBy = updatedBy;
  await record.save();
  return record.toObject();
};

export const approveStationAttendanceForDate = async (
  tenantId,
  dateValue,
  updatedBy,
  employeeId?,
  employeeIds?: string[],
) => {
  const { date, nextDate } = readStationDateRange(dateValue, true);
  await assertAttendancePeriodIsEditable(
    tenantId,
    date,
    "Station attendance",
  );
  const result = await AttendanceRecord.updateMany(
    {
      tenantId,
      isActive: true,
      date: { $gte: date, $lt: nextDate },
      stationApprovalStatus: "PENDING",
      $or: [{ punchInSource: "manual" }, { punchOutSource: "manual" }],
      ...(employeeId && { employeeId }),
      ...(!employeeId && employeeIds && { employeeId: { $in: employeeIds } }),
    },
    { $set: { stationApprovalStatus: "APPROVED", updatedBy } },
  );
  return result.modifiedCount;
};

export const getMonthlyAttendanceReport = async (
  tenantId,
  monthValue,
  yearValue,
  employeeIds?: string[],
) => {
  const month = Number(monthValue);
  const year = Number(yearValue);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw { statusCode: 400, message: "Month must be between 1 and 12" };
  }
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(year) || year < 2000 || year > currentYear + 1) {
    throw {
      statusCode: 400,
      message: `Year must be between 2000 and ${currentYear + 1}`,
    };
  }

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);
  const [records, leaveRequests] = await Promise.all([
    AttendanceRecord.find({
      tenantId,
      ...(employeeIds && { employeeId: { $in: employeeIds } }),
      date: { $gte: start, $lt: end },
    })
      .select("employeeId date punchInTime punchOutTime status fineAmount overtimeMinutes")
      .lean(),
    LeaveRequest.find({
      tenantId,
      ...(employeeIds && { employeeId: { $in: employeeIds } }),
      isActive: true,
      status: "APPROVED",
      startDate: { $lt: end },
      endDate: { $gte: start },
    })
      .populate("leaveTypeId", "name")
      .lean(),
  ]);
  const participatingEmployeeIds = [
    ...new Set([
      ...records.map((record) => record.employeeId.toString()),
      ...leaveRequests.map((request) => request.employeeId.toString()),
    ]),
  ];
  const employees = await Employee.find({
    tenantId,
    ...(employeeIds && { _id: { $in: employeeIds } }),
    $or: [
      { isActive: true },
      { _id: { $in: participatingEmployeeIds } },
    ],
  })
    .select("_id name employeeCode joiningDate")
    .sort({ employeeCode: 1 })
    .lean();

  return buildMonthlyAttendanceRows(
    employees,
    records,
    leaveRequests,
    month,
    year,
  );
};
