import { getIndiaShiftStart } from "./businessTime";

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
