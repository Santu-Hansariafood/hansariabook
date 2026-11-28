import LeaveRequest from "../models/LeaveRequest";
import LeaveBalance from "../models/LeaveBalance";
import Employee from "../models/Employee";
import LeaveType from "../models/LeaveType";

const dayDiffInclusive = (start, end) => {
  const s = new Date(start);
  const e = new Date(end);
  s.setHours(0, 0, 0, 0);
  e.setHours(0, 0, 0, 0);
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
};

export const createLeaveRequest = async (
  tenantId,
  employeeId,
  leaveTypeId,
  startDate,
  endDate,
  reason,
  attachmentUrl,
  createdBy,
) => {
  const parsedStart = new Date(startDate);
  const parsedEnd = new Date(endDate);
  if (
    Number.isNaN(parsedStart.getTime()) ||
    Number.isNaN(parsedEnd.getTime())
  ) {
    throw {
      statusCode: 400,
      message: "Start and end dates must be valid dates",
    };
  }
  if (
    reason !== undefined &&
    (typeof reason !== "string" || reason.length > 2000)
  ) {
    throw {
      statusCode: 400,
      message: "Reason must be a text value of at most 2000 characters",
    };
  }
  if (
    attachmentUrl !== undefined &&
    (typeof attachmentUrl !== "string" || attachmentUrl.length > 2048)
  ) {
    throw {
      statusCode: 400,
      message: "Attachment URL must be a text value of at most 2048 characters",
    };
  }
  const [employee, leaveType] = await Promise.all([
    Employee.findOne({ _id: employeeId, tenantId, isActive: true }).select(
      "_id",
    ),
    LeaveType.findOne({ _id: leaveTypeId, tenantId, isActive: true }).select(
      "_id",
    ),
  ]);
  if (!employee) {
    throw {
      statusCode: 400,
      message: "Select an active employee in your workspace",
    };
  }
  if (!leaveType) {
    throw {
      statusCode: 400,
      message: "Select an active leave type in your workspace",
    };
  }
  const totalDays = dayDiffInclusive(startDate, endDate);
  if (totalDays <= 0) {
    throw {
      statusCode: 400,
      message: "End date must be on or after start date",
    };
  }
  const year = new Date(startDate).getFullYear();
  const balance = await LeaveBalance.findOne({
    tenantId,
    employeeId,
    leaveTypeId,
    year,
  });
  if (balance && balance.remaining < totalDays) {
    throw {
      statusCode: 400,
      message: "Insufficient leave balance for the requested days",
    };
  }

  const requestData = {
    tenantId,
    employeeId,
    leaveTypeId,
    startDate,
    endDate,
    totalDays,
    status: "PENDING" as const,
    isActive: true,
    ...(reason && { reason }),
    ...(attachmentUrl && { attachmentUrl }),
    ...(createdBy && { createdBy }),
  };
  return await LeaveRequest.create(requestData);
};

export const approveLeaveRequest = async (tenantId, requestId, approvedBy) => {
  const request = await LeaveRequest.findOne({ _id: requestId, tenantId });
  if (!request) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  if (request.status !== "PENDING") {
    throw {
      statusCode: 409,
      message: "This leave request has already been actioned",
    };
  }
  const year = new Date(request.startDate).getFullYear();

  let balance = await LeaveBalance.findOne({
    tenantId,
    employeeId: request.employeeId,
    leaveTypeId: request.leaveTypeId,
    year,
  });
  if (!balance) {
    balance = await LeaveBalance.create({
      tenantId,
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      year,
      allotted: 0,
      used: request.totalDays,
      remaining: -request.totalDays,
      isActive: true,
    });
  } else {
    balance.used = balance.used + request.totalDays;
    balance.remaining = balance.remaining - request.totalDays;
    await balance.save();
  }

  request.status = "APPROVED";
  request.approvedBy = approvedBy;
  request.actionedAt = new Date();
  await request.save();
  return request;
};

export const rejectLeaveRequest = async (
  tenantId,
  requestId,
  approvedBy,
  remarks,
) => {
  const request = await LeaveRequest.findOne({ _id: requestId, tenantId });
  if (!request) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  if (request.status !== "PENDING") {
    throw {
      statusCode: 409,
      message: "This leave request has already been actioned",
    };
  }
  request.status = "REJECTED";
  request.approvedBy = approvedBy;
  request.actionedAt = new Date();
  if (remarks)
    request.reason = `${request.reason || ""} | Rejection remarks: ${remarks}`;
  await request.save();
  return request;
};
