import Employee from "../models/Employee";
import OvertimeTimesheet from "../models/OvertimeTimesheet";
import {
  hasOverlappingOvertimeEntries,
  type OvertimeEntryInput,
} from "../utils/overtimeTimesheetValidation";

const getTodayInIndia = () => {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = Number(dateParts.find((part) => part.type === "year")?.value);
  const month = Number(dateParts.find((part) => part.type === "month")?.value);
  const day = Number(dateParts.find((part) => part.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day) - (5 * 60 + 30) * 60 * 1000);
};

export const getMyRecentTimesheets = async (
  tenantId: string,
  employeeId: string,
) => {
  const today = getTodayInIndia();
  const fromDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  return OvertimeTimesheet.find({
    tenantId,
    employeeId,
    workDate: { $gte: fromDate, $lte: today },
  })
    .sort({ workDate: -1, createdAt: -1 })
    .limit(50)
    .lean();
};

export const submitOvertimeTimesheet = async (
  tenantId: string,
  employeeId: string,
  userId: string,
  entries: OvertimeEntryInput[],
) => {
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId,
    isActive: true,
  })
    .select("_id")
    .lean();
  if (!employee)
    throw { statusCode: 404, message: "Active employee profile not found" };

  const workDate = getTodayInIndia();
  const existingSheets = await OvertimeTimesheet.find({
    tenantId,
    employeeId,
    workDate,
    status: { $in: ["PENDING", "APPROVED"] },
  })
    .select("entries")
    .lean();
  const existingEntries = existingSheets.flatMap((sheet) => sheet.entries);
  if (hasOverlappingOvertimeEntries([...existingEntries, ...entries])) {
    throw {
      statusCode: 409,
      message:
        "These hours overlap an overtime entry already submitted for today",
    };
  }

  const totalMinutes = entries.reduce(
    (total, entry) => total + entry.minutes,
    0,
  );
  return OvertimeTimesheet.create({
    tenantId,
    employeeId,
    workDate,
    entries,
    totalMinutes,
    status: "PENDING",
    createdBy: userId,
  });
};

export const listPendingOvertimeTimesheets = async (
  tenantId: string,
  page: number,
  limit: number,
  offset: number,
  employeeIds?: string[],
) => {
  const filter = {
    tenantId,
    status: "PENDING" as const,
    ...(employeeIds && { employeeId: { $in: employeeIds } }),
  };
  const [items, total] = await Promise.all([
    OvertimeTimesheet.find(filter)
      .populate("employeeId", "name employeeCode")
      .sort({ workDate: -1, createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    OvertimeTimesheet.countDocuments(filter),
  ]);
  return {
    items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const reviewOvertimeTimesheet = async (
  tenantId: string,
  timesheetId: string,
  reviewerId: string,
  status: "APPROVED" | "REJECTED",
  reviewNote?: string,
  employeeIds?: string[],
) => {
  const timesheet = await OvertimeTimesheet.findOneAndUpdate(
    {
      _id: timesheetId,
      tenantId,
      status: "PENDING",
      ...(employeeIds && { employeeId: { $in: employeeIds } }),
    },
    {
      $set: {
        status,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        ...(reviewNote && { reviewNote }),
      },
    },
    { new: true, runValidators: true },
  ).populate("employeeId", "name employeeCode");
  if (timesheet) return timesheet;

  const exists = await OvertimeTimesheet.exists({
    _id: timesheetId,
    tenantId,
    ...(employeeIds && { employeeId: { $in: employeeIds } }),
  });
  if (!exists)
    throw { statusCode: 404, message: "Overtime timesheet not found" };
  throw {
    statusCode: 409,
    message: "This overtime timesheet has already been reviewed",
  };
};
