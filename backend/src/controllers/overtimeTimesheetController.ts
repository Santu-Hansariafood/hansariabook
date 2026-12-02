import * as overtimeTimesheetService from "../services/overtimeTimesheetService";
import { normalizeOvertimeEntries } from "../utils/overtimeTimesheetValidation";
import { readPagination } from "../utils/pagination";

export const getMyOvertimeTimesheets = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "A linked employee account is required to submit overtime",
    };
  }
  const items = await overtimeTimesheetService.getMyRecentTimesheets(
    req.user.tenantId,
    req.user.employeeId,
  );
  res.status(200).json({ success: true, data: { items } });
};

export const submitOvertimeTimesheet = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "A linked employee account is required to submit overtime",
    };
  }
  if ("date" in req.body || "workDate" in req.body) {
    throw {
      statusCode: 400,
      message:
        "Overtime can only be submitted for today; the work date is set automatically",
    };
  }
  const entries = normalizeOvertimeEntries(req.body.entries);
  const timesheet = await overtimeTimesheetService.submitOvertimeTimesheet(
    req.user.tenantId,
    req.user.employeeId,
    req.user.userId,
    entries,
  );
  res.status(201).json({ success: true, data: timesheet });
};

export const listPendingOvertimeTimesheets = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const data = await overtimeTimesheetService.listPendingOvertimeTimesheets(
    req.user.tenantId,
    page,
    limit,
    offset,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data });
};

export const reviewOvertimeTimesheet = async (req, res) => {
  const { status, reviewNote } = req.body;
  if (status !== "APPROVED" && status !== "REJECTED") {
    throw {
      statusCode: 400,
      message: "Choose APPROVED or REJECTED for the overtime review",
    };
  }
  if (
    reviewNote !== undefined &&
    (typeof reviewNote !== "string" || reviewNote.trim().length > 500)
  ) {
    throw {
      statusCode: 400,
      message: "Review notes must be 500 characters or fewer",
    };
  }
  const timesheet = await overtimeTimesheetService.reviewOvertimeTimesheet(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
    status,
    typeof reviewNote === "string" ? reviewNote.trim() : undefined,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data: timesheet });
};
