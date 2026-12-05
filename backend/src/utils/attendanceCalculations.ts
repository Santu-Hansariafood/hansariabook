import {
  getIndiaCalendarDateParts,
  getIndiaShiftStart,
} from "./businessTime";

export const ATTENDANCE_LATE_GRACE_MINUTES = 10;
export const MONTHLY_SATURDAY_OVERTIME_THRESHOLD_MINUTES = 90;

export const isIndiaSaturday = (date: Date) => {
  const { year, month, day } = getIndiaCalendarDateParts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 6;
};

export const calculateEarlyArrivalOvertimeMinutes = (
  punchInTime: Date,
  attendanceDate: Date,
  shiftStartTime?: string,
) => {
  if (!shiftStartTime) return 0;
  const shiftStart = getIndiaShiftStart(attendanceDate, shiftStartTime);
  return Math.max(
    0,
    Math.round((shiftStart.getTime() - punchInTime.getTime()) / 60_000),
  );
};

export const calculateSaturdayOvertimeMinutes = (
  punchInTime: Date,
  punchOutTime: Date,
  attendanceDate: Date,
  shiftStartTime?: string,
  shiftEndTime?: string,
) => {
  if (
    !isIndiaSaturday(attendanceDate) ||
    !shiftStartTime ||
    !shiftEndTime
  ) {
    return 0;
  }

  const shiftStart = getIndiaShiftStart(attendanceDate, shiftStartTime);
  if (punchInTime >= shiftStart) return 0;

  const shiftEnd = getIndiaShiftStart(attendanceDate, shiftEndTime);
  if (shiftEnd <= shiftStart) {
    shiftEnd.setTime(shiftEnd.getTime() + 24 * 60 * 60 * 1000);
  }
  return Math.max(
    0,
    Math.floor((punchOutTime.getTime() - shiftEnd.getTime()) / 60_000),
  );
};

export const allocateMonthlySaturdayOvertime = (
  priorQualifyingMinutes: number,
  currentQualifyingMinutes: number,
) =>
  Math.max(
    0,
    priorQualifyingMinutes +
      currentQualifyingMinutes -
      MONTHLY_SATURDAY_OVERTIME_THRESHOLD_MINUTES,
  ) -
  Math.max(
    0,
    priorQualifyingMinutes - MONTHLY_SATURDAY_OVERTIME_THRESHOLD_MINUTES,
  );
