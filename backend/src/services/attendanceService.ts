import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import Shift from "../models/Shift";
import {
  enqueueLateArrivalWarning,
  processPendingEmailOutbox,
} from "./emailOutboxService";
import {
  getIndiaBusinessDate,
  getIndiaShiftStart,
} from "../utils/businessTime";
import {
  ATTENDANCE_LATE_GRACE_MINUTES,
  calculateEarlyArrivalOvertimeMinutes,
  isIndiaSaturday,
} from "../utils/attendanceCalculations";
import { assertAttendancePeriodIsEditable } from "./attendanceLockService";
import { recalculateMonthlySaturdayOvertime } from "./attendanceOvertimeService";
import { assertPunchAllowed } from "../utils/nonWorkingDay";

const startOfDay = (d) => {
  if (!d) return getIndiaBusinessDate();
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
};

const getPunchSource = (deviceType) =>
  ["office", "manual", "face", "selfie"].includes(deviceType)
    ? deviceType
    : "mobile";

export const punchIn = async (
  tenantId,
  employeeId,
  location,
  deviceType = "mobile",
  faceCapture?: { path: string; consentAt: Date },
  locationConsentAt?: Date,
) => {
  const employee = await Employee.findOne({ _id: employeeId, tenantId });
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  const now = new Date();
  const today = getIndiaBusinessDate(now);
  await assertAttendancePeriodIsEditable(tenantId, today, "Punches");
  await assertPunchAllowed(tenantId, today);
  const existing = await AttendanceRecord.findOne({
    tenantId,
    employeeId,
    date: today,
  });
  if (existing && existing.punchInTime) {
    throw { statusCode: 409, message: "Employee has already punched in today" };
  }

  const shift = employee.shiftId
    ? await Shift.findOne({ _id: employee.shiftId, tenantId })
    : null;
  let lateMinutes = 0;
  let overtimeMinutes = 0;
  if (shift) {
    const shiftStart = getIndiaShiftStart(now, shift.startTime);
    overtimeMinutes = isIndiaSaturday(today)
      ? 0
      : calculateEarlyArrivalOvertimeMinutes(now, today, shift.startTime);
    shiftStart.setMinutes(
      shiftStart.getMinutes() + ATTENDANCE_LATE_GRACE_MINUTES,
    );
    lateMinutes = Math.max(
      0,
      Math.ceil((now.getTime() - shiftStart.getTime()) / 60000),
    );
  }

  const initialStatus: "PRESENT" | "IN_PROGRESS" =
    deviceType === "face" ? "PRESENT" : "IN_PROGRESS";
  const attendanceData = {
    tenantId,
    employeeId,
    date: today,
    punchInTime: now,
    status: initialStatus,
    lateMinutes,
    overtimeMinutes,
    isActive: true,
    punchInSource: getPunchSource(deviceType),
    ...(faceCapture && {
      punchInFaceImagePath: faceCapture.path,
      punchInFaceConsentAt: faceCapture.consentAt,
    }),
    ...(deviceType === "selfie" && {
      punchInSelfieReviewStatus: "PENDING" as const,
    }),
    ...(deviceType === "manual" && {
      stationApprovalStatus: "PENDING" as const,
    }),
    ...(location && { punchInLocation: location }),
    ...(locationConsentAt && {
      punchInLocationConsentAt: locationConsentAt,
      locationTrackingConsentAt: locationConsentAt,
    }),
  };

  if (existing) {
    existing.punchInTime = now;
    existing.status = initialStatus;
    existing.lateMinutes = lateMinutes;
    existing.overtimeMinutes = overtimeMinutes;
    existing.punchInSource = getPunchSource(deviceType);
    if (faceCapture) {
      existing.punchInFaceImagePath = faceCapture.path;
      existing.punchInFaceConsentAt = faceCapture.consentAt;
    }
    if (deviceType === "selfie") {
      existing.punchInSelfieReviewStatus = "PENDING";
    }
    if (deviceType === "manual") {
      existing.stationApprovalStatus = "PENDING";
    }
    if (location) existing.punchInLocation = location;
    if (locationConsentAt) {
      existing.punchInLocationConsentAt = locationConsentAt;
      existing.locationTrackingConsentAt = locationConsentAt;
    }
    await existing.save();
    if (lateMinutes > 0) {
      try {
        const queued = await enqueueLateArrivalWarning(
          tenantId,
          employeeId,
          now,
        );
        if (queued) {
          void processPendingEmailOutbox().catch((error) => {
            console.error(
              "Unable to start late-arrival email delivery:",
              error,
            );
          });
        }
      } catch (error) {
        console.error(
          `Unable to queue late-arrival email for employee ${employeeId}:`,
          error,
        );
      }
    }
    return existing;
  }

  const record = await AttendanceRecord.create(attendanceData);
  if (lateMinutes > 0) {
    try {
      const queued = await enqueueLateArrivalWarning(tenantId, employeeId, now);
      if (queued) {
        void processPendingEmailOutbox().catch((error) => {
          console.error("Unable to start late-arrival email delivery:", error);
        });
      }
    } catch (error) {
      console.error(
        `Unable to queue late-arrival email for employee ${employeeId}:`,
        error,
      );
    }
  }
  return record;
};

export const punchOut = async (
  tenantId,
  employeeId,
  location,
  deviceType = "mobile",
  faceCapture?: { path: string; consentAt: Date },
  locationConsentAt?: Date,
) => {
  const today = getIndiaBusinessDate();
  await assertAttendancePeriodIsEditable(tenantId, today, "Punches");
  await assertPunchAllowed(tenantId, today);
  const record = await AttendanceRecord.findOne({
    tenantId,
    employeeId,
    date: today,
  });
  if (!record || !record.punchInTime) {
    throw { statusCode: 404, message: "No punch-in record found for today" };
  }
  if (record.punchOutTime) {
    throw {
      statusCode: 409,
      message: "Employee has already punched out today",
    };
  }
  const now = new Date();
  const workingHours =
    (now.getTime() - record.punchInTime.getTime()) / (1000 * 60 * 60);

  const employee = await Employee.findOne({ _id: employeeId, tenantId });
  const shift =
    employee?.shiftId
      ? await Shift.findOne({ _id: employee.shiftId, tenantId })
      : null;
  const isSaturday = isIndiaSaturday(record.date);
  const overtimeMinutes = isSaturday
    ? 0
    : calculateEarlyArrivalOvertimeMinutes(
        record.punchInTime,
        record.date,
        shift?.startTime,
      );

  record.punchOutTime = now;
  record.punchOutSource = getPunchSource(deviceType);
  if (faceCapture) {
    record.punchOutFaceImagePath = faceCapture.path;
    record.punchOutFaceConsentAt = faceCapture.consentAt;
  }
  if (deviceType === "selfie") {
    record.punchOutSelfieReviewStatus = "PENDING";
  }
  if (deviceType === "manual") {
    record.stationApprovalStatus = "PENDING";
  }
  record.workingHours = Math.round(workingHours * 100) / 100;
  record.overtimeMinutes = overtimeMinutes;
  if (location) record.punchOutLocation = location;
  if (locationConsentAt) {
    record.punchOutLocationConsentAt = locationConsentAt;
  }
  if (deviceType === "face") {
    record.status = "PRESENT";
  } else {
    const isLate = record.status === "LATE" || record.lateMinutes > 0;
    record.status = workingHours < 4 ? "HALF_DAY" : isLate ? "LATE" : "PRESENT";
  }
  await record.save();
  if (isSaturday && shift?.startTime && shift?.endTime) {
    record.overtimeMinutes = await recalculateMonthlySaturdayOvertime(
      tenantId,
      employeeId,
      record.date,
      shift,
    );
  }
  return record;
};

export const getMusterRoll = async (
  tenantId,
  month,
  year,
  branchId,
  departmentId,
  assignedEmployeeIds?: string[],
) => {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);

  const employeeFilter = {
    tenantId,
    ...(assignedEmployeeIds && { _id: { $in: assignedEmployeeIds } }),
    ...(branchId && { branchId }),
    ...(departmentId && { departmentId }),
  };
  const employees = await Employee.find(employeeFilter)
    .select("_id name employeeCode")
    .lean();
  const employeeIds = employees.map((e) => e._id);

  const records = await AttendanceRecord.find({
    tenantId,
    employeeId: { $in: employeeIds },
    date: { $gte: startDate, $lte: endDate },
  })
    .select("employeeId date status")
    .lean();

  const daysByEmployee = new Map<string, Record<string, string>>();
  records.forEach((record) => {
    const employeeId = record.employeeId.toString();
    const days = daysByEmployee.get(employeeId) ?? {};
    days[new Date(record.date).getDate()] = record.status;
    daysByEmployee.set(employeeId, days);
  });

  const grid = employees.map((emp) => {
    return {
      employeeId: emp._id,
      employeeName: emp.name,
      employeeCode: emp.employeeCode,
      days: daysByEmployee.get(emp._id.toString()) ?? {},
    };
  });

  return { month, year, employees: grid };
};

export const getAttendanceSummary = async (
  tenantId,
  date,
  branchId,
  assignedEmployeeIds?: string[],
) => {
  const targetDate = startOfDay(date ? new Date(date) : undefined);
  const employeeFilter = {
    tenantId,
    isActive: true,
    ...(assignedEmployeeIds && { _id: { $in: assignedEmployeeIds } }),
    ...(branchId && { branchId }),
  };
  const totalEmployees = await Employee.countDocuments(employeeFilter);
  const employees = await Employee.find(employeeFilter).select("_id").lean();
  const employeeIds = employees.map((e) => e._id);

  const records = await AttendanceRecord.find({
    tenantId,
    employeeId: { $in: employeeIds },
    date: targetDate,
  })
    .select(
      "punchInTime punchOutTime status lateMinutes punchInSource punchOutSource",
    )
    .lean();

  const completedRecords = records.filter(
    (r) => r.punchInTime && r.punchOutTime,
  );
  const present = records.filter(
    (r) => r.punchInTime && r.status === "PRESENT",
  ).length;
  const late = completedRecords.filter(
    (r) => r.status === "LATE" || r.lateMinutes > 0,
  ).length;
  const halfDay = completedRecords.filter(
    (r) => r.status === "HALF_DAY",
  ).length;
  const onLeave = records.filter((r) => r.status === "LEAVE").length;
  const resolvedEmployees = records.filter(
    (r) =>
      (r.punchInTime && (r.punchOutTime || r.status === "PRESENT")) ||
      ["LEAVE", "WEEK_OFF", "HOLIDAY"].includes(r.status),
  ).length;
  const absent = Math.max(0, totalEmployees - resolvedEmployees);

  const mobilePunches = records.filter(
    (r) => r.punchInSource === "mobile" || r.punchOutSource === "mobile",
  ).length;
  const officePunches = records.filter(
    (r) => r.punchInSource === "office" || r.punchOutSource === "office",
  ).length;
  const facePunches = records.filter(
    (r) => r.punchInSource === "face" || r.punchOutSource === "face",
  ).length;
  const selfiePunches = records.filter(
    (r) => r.punchInSource === "selfie" || r.punchOutSource === "selfie",
  ).length;
  const manualPunches = records.filter(
    (r) => r.punchInSource === "manual" || r.punchOutSource === "manual",
  ).length;

  return {
    date: targetDate,
    totalEmployees,
    present,
    late,
    halfDay,
    onLeave,
    absent,
    mobilePunches,
    officePunches,
    facePunches,
    selfiePunches,
    manualPunches,
  };
};
