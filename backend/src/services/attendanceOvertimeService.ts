import AttendanceRecord from "../models/AttendanceRecord";
import {
  allocateMonthlySaturdayOvertime,
  calculateSaturdayOvertimeMinutes,
  isIndiaSaturday,
} from "../utils/attendanceCalculations";
import { getIndiaCalendarDateParts } from "../utils/businessTime";

export const recalculateMonthlySaturdayOvertime = async (
  tenantId,
  employeeId,
  attendanceDate: Date,
  shift?: { startTime?: string; endTime?: string } | null,
) => {
  const { year, month, day } = getIndiaCalendarDateParts(attendanceDate);
  const monthStart = new Date(year, month - 1, 1);
  const nextMonth = new Date(year, month, 1);
  const records = await AttendanceRecord.find({
    tenantId,
    employeeId,
    date: { $gte: monthStart, $lt: nextMonth },
  })
    .select("_id date punchInTime punchOutTime overtimeMinutes")
    .sort({ date: 1, punchInTime: 1 })
    .lean();

  let priorQualifyingMinutes = 0;
  let targetOvertimeMinutes = 0;
  for (const record of records) {
    if (!isIndiaSaturday(record.date)) continue;
    const qualifyingMinutes =
      record.punchInTime && record.punchOutTime
        ? calculateSaturdayOvertimeMinutes(
            record.punchInTime,
            record.punchOutTime,
            record.date,
            shift?.startTime,
            shift?.endTime,
          )
        : 0;

    const overtimeMinutes = allocateMonthlySaturdayOvertime(
      priorQualifyingMinutes,
      qualifyingMinutes,
    );
    priorQualifyingMinutes += qualifyingMinutes;
    if (record.overtimeMinutes !== overtimeMinutes) {
      await AttendanceRecord.updateOne(
        { _id: record._id },
        { $set: { overtimeMinutes } },
      );
    }
    const recordParts = getIndiaCalendarDateParts(new Date(record.date));
    if (
      recordParts.year === year &&
      recordParts.month === month &&
      recordParts.day === day
    ) {
      targetOvertimeMinutes = overtimeMinutes;
    }
  }
  return targetOvertimeMinutes;
};
