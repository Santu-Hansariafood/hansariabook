import {
  getIndiaCalendarDateParts,
  getIndiaShiftStart,
} from "../utils/businessTime";
import {
  ATTENDANCE_LATE_GRACE_MINUTES,
  calculateEarlyArrivalOvertimeMinutes,
  isIndiaSaturday,
} from "../utils/attendanceCalculations";

export const attendanceRecordStatuses = [
  "IN_PROGRESS",
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "LEAVE",
  "WEEK_OFF",
  "HOLIDAY",
] as const;
type AttendanceRecordStatus = (typeof attendanceRecordStatuses)[number];

export const readAbsentToPresentReason = (
  previousStatus: string,
  nextStatus: string,
  userRole: string,
  value: unknown,
) => {
  if (previousStatus !== "ABSENT" || nextStatus !== "PRESENT") return "";
  if (userRole !== "admin") {
    throw {
      statusCode: 403,
      message: "Only an admin can change an absent record to present",
    };
  }
  const reason = typeof value === "string" ? value.trim() : "";
  if (!reason || reason.length > 1000) {
    throw {
      statusCode: 400,
      message:
        "A reason of 1 to 1000 characters is required when changing absent attendance to present",
    };
  }
  return reason;
};

const isNonPunchStatus = (status: string) =>
  ["ABSENT", "LEAVE", "WEEK_OFF", "HOLIDAY"].includes(status);

const readTime = (value: unknown, date: Date, field: string) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw { statusCode: 400, message: `${field} must be a valid time` };
  }
  return getIndiaShiftStart(date, value);
};

export const buildAttendanceEditFields = (
  input: Record<string, unknown>,
  date: Date,
  shift?: {
    startTime?: string;
    endTime?: string;
    gracePeriodMinutes?: number;
    breakMinutes?: number;
  } | null,
) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw { statusCode: 400, message: "Attendance edit details are required" };
  }
  const status = input.status;
  if (
    typeof status !== "string" ||
    !attendanceRecordStatuses.includes(
      status as (typeof attendanceRecordStatuses)[number],
    )
  ) {
    throw { statusCode: 400, message: "Select a valid attendance status" };
  }

  const rawFine = input.fineAmount;
  const fineAmount = rawFine === "" || rawFine === null ? 0 : Number(rawFine);
  if (!Number.isFinite(fineAmount) || fineAmount < 0) {
    throw {
      statusCode: 400,
      message: "Fine must be a non-negative amount",
    };
  }

  const punchInTime = readTime(input.punchInTime, date, "Punch-in time");
  let punchOutTime = readTime(input.punchOutTime, date, "Punch-out time");
  if (!punchInTime && punchOutTime) {
    throw {
      statusCode: 400,
      message: "Punch-in time is required when punch-out time is entered",
    };
  }
  if (!punchInTime && !isNonPunchStatus(status)) {
    throw {
      statusCode: 400,
      message: "Choose an absent, leave, week-off, or holiday status without punch times",
    };
  }
  if (punchInTime && isNonPunchStatus(status)) {
    throw {
      statusCode: 400,
      message: "Clear punch times before setting an absent, leave, week-off, or holiday status",
    };
  }

  if (punchInTime && punchOutTime && punchOutTime <= punchInTime) {
    if (punchOutTime.getTime() === punchInTime.getTime()) {
      throw {
        statusCode: 400,
        message: "Punch-out time must be later than punch-in time",
      };
    }
    punchOutTime = new Date(punchOutTime.getTime() + 24 * 60 * 60 * 1000);
  }

  let workingHours: number | undefined;
  let overtimeMinutes = punchInTime
    ? isIndiaSaturday(date)
      ? 0
      : calculateEarlyArrivalOvertimeMinutes(
          punchInTime,
          date,
          shift?.startTime,
        )
    : undefined;
  if (punchInTime && punchOutTime) {
    const workedMinutes = Math.round(
      (punchOutTime.getTime() - punchInTime.getTime()) / 60_000,
    );
    workingHours = Math.round((workedMinutes / 60) * 100) / 100;
  }

  let lateMinutes = 0;
  if (punchInTime && shift?.startTime) {
    const shiftStart = getIndiaShiftStart(date, shift.startTime);
    shiftStart.setMinutes(shiftStart.getMinutes() + ATTENDANCE_LATE_GRACE_MINUTES);
    lateMinutes = Math.max(
      0,
      Math.ceil((punchInTime.getTime() - shiftStart.getTime()) / 60_000),
    );
  }

  return {
    punchInTime,
    punchOutTime,
    workingHours,
    overtimeMinutes,
    lateMinutes,
    status,
    fineAmount: Math.round(fineAmount * 100) / 100,
  };
};

export const buildStationAttendanceFields = (
  input: Record<string, unknown>,
  date: Date,
  shift?: {
    startTime?: string;
    endTime?: string;
    gracePeriodMinutes?: number;
    breakMinutes?: number;
  } | null,
  fineAmount = 0,
) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw {
      statusCode: 400,
      message: "Station attendance details are required",
    };
  }
  if (
    input.punchInTime === undefined ||
    input.punchInTime === null ||
    input.punchInTime === ""
  ) {
    throw {
      statusCode: 400,
      message: "Punch-in time is required for a station entry",
    };
  }
  const fields = buildAttendanceEditFields(
    {
      punchInTime: input.punchInTime,
      punchOutTime: input.punchOutTime,
      status: input.punchOutTime ? "PRESENT" : "IN_PROGRESS",
      fineAmount,
    },
    date,
    shift,
  );
  let status: AttendanceRecordStatus = "IN_PROGRESS";
  if (fields.punchOutTime) {
    status =
      (fields.workingHours ?? 0) < 4
        ? "HALF_DAY"
        : fields.lateMinutes > 0
          ? "LATE"
          : "PRESENT";
  }
  return { ...fields, status };
};

const dateKey = (date: Date) => {
  const parts = getIndiaCalendarDateParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
};

export const buildMonthlyAttendanceRows = (
  employees: Array<{
    _id: unknown;
    name: string;
    employeeCode: string;
    joiningDate?: Date | string;
  }>,
  records: Array<Record<string, any>>,
  leaveRequests: Array<Record<string, any>>,
  month: number,
  year: number,
) => {
  const daysInMonth = new Date(year, month, 0).getDate();
  const recordsByDay = new Map<string, Record<string, any>>();
  records.forEach((record) => {
    recordsByDay.set(
      `${record.employeeId.toString()}:${dateKey(new Date(record.date))}`,
      record,
    );
  });
  const leavesByDay = new Map<string, string>();
  leaveRequests.forEach((request) => {
    const start = new Date(request.startDate);
    const end = new Date(request.endDate);
    const leaveName =
      typeof request.leaveTypeId === "object" && request.leaveTypeId?.name
        ? request.leaveTypeId.name
        : "Leave";
    for (let day = 1; day <= daysInMonth; day += 1) {
      const currentKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (currentKey >= dateKey(start) && currentKey <= dateKey(end)) {
        leavesByDay.set(
          `${request.employeeId.toString()}:${currentKey}`,
          leaveName,
        );
      }
    }
  });

  const rows = [];
  for (const employee of employees) {
    for (let day = 1; day <= daysInMonth; day += 1) {
      const currentKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (
        employee.joiningDate &&
        dateKey(new Date(employee.joiningDate)) > currentKey
      ) {
        continue;
      }
      const key = `${employee._id.toString()}:${currentKey}`;
      const record = recordsByDay.get(key);
      const leaveType = leavesByDay.get(key);
      rows.push({
        employeeName: employee.name,
        employeeCode: employee.employeeCode,
        date: currentKey,
        punchInTime: record?.punchInTime ?? null,
        punchOutTime: record?.punchOutTime ?? null,
        status: record?.status ?? (leaveType ? "LEAVE" : "UNMARKED"),
        fineAmount: record?.fineAmount ?? 0,
        overtimeMinutes: record?.overtimeMinutes ?? 0,
        leave: leaveType ?? (record?.status === "LEAVE" ? "Leave" : ""),
      });
    }
  }
  return rows;
};
