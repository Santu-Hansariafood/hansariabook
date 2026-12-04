import PayrollRun from "../models/PayrollRun";
import { getIndiaCalendarDateParts } from "../utils/businessTime";

export const isAttendancePeriodLocked = async (tenantId, date: Date) => {
  const { month, year } = getIndiaCalendarDateParts(date);
  return Boolean(
    await PayrollRun.exists({ tenantId, month, year, isActive: true }),
  );
};

export const assertAttendancePeriodIsEditable = async (
  tenantId,
  date: Date,
  action = "Attendance",
) => {
  if (await isAttendancePeriodLocked(tenantId, date)) {
    throw {
      statusCode: 409,
      message: `${action} cannot be changed while a payroll run exists for this month`,
    };
  }
};
