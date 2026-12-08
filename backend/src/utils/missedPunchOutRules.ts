import { getIndiaCalendarDateParts, getIndiaShiftStart } from "./businessTime";

export type MissedPunchOutAction =
  | "FIRST_WARNING"
  | "NO_NOTICE"
  | "ABSENT_AND_DEDUCT";

export const getMissedPunchOutCutoff = (
  date: Date,
  shift: { startTime: string; endTime: string; gracePeriodMinutes?: number },
) => {
  const cutoff = getIndiaShiftStart(date, shift.endTime);
  const shiftStart = getIndiaShiftStart(date, shift.startTime);
  if (cutoff <= shiftStart) cutoff.setTime(cutoff.getTime() + 86400000);
  cutoff.setMinutes(cutoff.getMinutes() + (shift.gracePeriodMinutes ?? 0));
  return cutoff;
};

export const getMissedPunchOutAction = (
  occurrence: number,
): MissedPunchOutAction => {
  if (occurrence === 1) return "FIRST_WARNING";
  if (occurrence >= 3) return "ABSENT_AND_DEDUCT";
  return "NO_NOTICE";
};

export const getIndiaAttendanceMonthKey = (date: Date) => {
  const { year, month } = getIndiaCalendarDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}`;
};
