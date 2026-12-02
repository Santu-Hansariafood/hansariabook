import LeaveRequest from "../models/LeaveRequest";
import Employee from "../models/Employee";
import LeaveType from "../models/LeaveType";
import * as leaveService from "../services/leaveService";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";

export const listLeaveRequests = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const status =
    typeof req.query.status === "string"
      ? req.query.status.toUpperCase()
      : undefined;
  const validStatuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];
  if (status && !validStatuses.includes(status)) {
    throw {
      statusCode: 400,
      message: "Status must be one of PENDING, APPROVED, REJECTED, CANCELLED",
    };
  }
  const filter = {
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
    ...(status && { status }),
  };
  const items = await LeaveRequest.find(filter)
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await LeaveRequest.countDocuments(filter);
  res
    .status(200)
    .json({
      success: true,
      data: {
        items,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
};

export const createLeaveRequest = async (req, res) => {
  const { leaveTypeId, startDate, endDate, reason, attachmentUrl } = req.body;
  const employeeId =
    req.user.role === "employee" ? req.user.employeeId : req.body.employeeId;
  if (req.user.role === "employee" && !employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  if (!employeeId || !leaveTypeId || !startDate || !endDate) {
    throw {
      statusCode: 400,
      message: "employeeId, leaveTypeId, startDate, and endDate are required",
    };
  }
  assertEmployeeAccess(req.user, employeeId);
  const request = await leaveService.createLeaveRequest(
    req.user.tenantId,
    employeeId,
    leaveTypeId,
    startDate,
    endDate,
    reason,
    attachmentUrl,
    req.user.userId,
  );
  res.status(201).json({ success: true, data: request });
};

export const getLeaveRequest = async (req, res) => {
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const request = await LeaveRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
  });
  if (!request) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  res.status(200).json({ success: true, data: request });
};

export const updateLeaveRequest = async (req, res) => {
  const request = await LeaveRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user),
  });
  if (!request) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  if (request.status !== "PENDING") {
    throw {
      statusCode: 409,
      message: "Only pending leave requests can be edited",
    };
  }
  if (
    req.user.role === "employee" &&
    (request.createdBy?.toString() !== req.user.userId ||
      request.employeeId.toString() !== req.user.employeeId)
  ) {
    throw {
      statusCode: 403,
      message: "You can only edit your own leave requests",
    };
  }

  const employeeId =
    req.user.role === "employee"
      ? req.user.employeeId
      : req.body.employeeId || request.employeeId;
  assertEmployeeAccess(req.user, employeeId);
  const leaveTypeId = req.body.leaveTypeId || request.leaveTypeId;
  const startDate = req.body.startDate
    ? new Date(req.body.startDate)
    : request.startDate;
  const endDate = req.body.endDate
    ? new Date(req.body.endDate)
    : request.endDate;
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate < startDate
  ) {
    throw {
      statusCode: 400,
      message: "End date must be on or after a valid start date",
    };
  }

  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  });
  if (!employee) {
    throw {
      statusCode: 400,
      message: "Select an active employee in your workspace",
    };
  }
  const leaveType = await LeaveType.findOne({
    _id: leaveTypeId,
    tenantId: req.user.tenantId,
    isActive: true,
  });
  if (!leaveType) {
    throw {
      statusCode: 400,
      message: "Select an active leave type in your workspace",
    };
  }

  const normalizedStart = new Date(startDate);
  const normalizedEnd = new Date(endDate);
  normalizedStart.setHours(0, 0, 0, 0);
  normalizedEnd.setHours(0, 0, 0, 0);
  request.employeeId = employeeId;
  request.leaveTypeId = leaveTypeId;
  request.startDate = startDate;
  request.endDate = endDate;
  request.totalDays =
    Math.round(
      (normalizedEnd.getTime() - normalizedStart.getTime()) /
        (1000 * 60 * 60 * 24),
    ) + 1;
  await leaveService.assertLeaveBalanceAvailability(
    req.user.tenantId,
    employeeId,
    leaveTypeId,
    startDate.getFullYear(),
    request.totalDays,
  );
  if (req.body.reason !== undefined) request.reason = req.body.reason;
  if (req.body.attachmentUrl !== undefined)
    request.attachmentUrl = req.body.attachmentUrl;
  request.updatedBy = req.user.userId;
  await request.save();

  res.status(200).json({ success: true, data: request });
};

export const deleteLeaveRequest = async (req, res) => {
  const request = await LeaveRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && {
      employeeId: req.user.employeeId,
      createdBy: req.user.userId,
    }),
    ...employeeAssignmentFilter(req.user),
  });
  if (!request) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  if (request.status !== "PENDING") {
    throw {
      statusCode: 409,
      message: "Only pending leave requests can be cancelled",
    };
  }
  request.isActive = false;
  request.status = "CANCELLED";
  request.updatedBy = req.user.userId;
  await request.save();
  res
    .status(200)
    .json({ success: true, message: "Leave request deleted successfully" });
};

export const approveLeaveRequest = async (req, res) => {
  const scopedRequest = await LeaveRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user),
  }).select("_id");
  if (!scopedRequest) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  const request = await leaveService.approveLeaveRequest(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data: request });
};

export const rejectLeaveRequest = async (req, res) => {
  const { remarks } = req.body;
  const scopedRequest = await LeaveRequest.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user),
  }).select("_id");
  if (!scopedRequest) {
    throw { statusCode: 404, message: "Leave request not found" };
  }
  const request = await leaveService.rejectLeaveRequest(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
    remarks,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data: request });
};
