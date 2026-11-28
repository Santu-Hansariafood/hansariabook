import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import LeaveRequest from "../models/LeaveRequest";
import PayrollRun from "../models/PayrollRun";
import Shift from "../models/Shift";
import { getIndiaCalendarDateParts } from "../utils/businessTime";
import {
  buildAttendanceEditFields,
  buildMonthlyAttendanceRows,
} from "./attendanceAdminRules";

export const updateAttendanceRecord = async (
  tenantId,
  recordId,
  updatedBy,
  input,
) => {
  const record = await AttendanceRecord.findOne({
    _id: recordId,
    tenantId,
  }).select("+punchInFaceImagePath +punchOutFaceImagePath");
  if (!record) {
    throw { statusCode: 404, message: "Attendance record not found" };
  }

  const { month, year } = getIndiaCalendarDateParts(record.date);
  const payrollIsProcessingOrFinalized = await PayrollRun.exists({
    tenantId,
    month,
    year,
    isActive: true,
  });
  if (payrollIsProcessingOrFinalized) {
    throw {
      statusCode: 409,
      message:
        "Attendance cannot be changed while a payroll run exists for this month",
    };
  }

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
  const previousPunchInTime = record.punchInTime?.getTime();
  const previousPunchOutTime = record.punchOutTime?.getTime();

  record.set(fields);
  if (previousPunchInTime !== fields.punchInTime?.getTime()) {
    record.punchInSource = fields.punchInTime ? "manual" : undefined;
  }
  if (previousPunchOutTime !== fields.punchOutTime?.getTime()) {
    record.punchOutSource = fields.punchOutTime ? "manual" : undefined;
  }
  record.updatedBy = updatedBy;
  await record.save();
  return record.toObject();
};

export const getMonthlyAttendanceReport = async (
  tenantId,
  monthValue,
  yearValue,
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
      date: { $gte: start, $lt: end },
    })
      .select("employeeId date punchInTime punchOutTime status fineAmount overtimeMinutes")
      .lean(),
    LeaveRequest.find({
      tenantId,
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
