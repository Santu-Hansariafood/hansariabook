import AssetItem from "../models/AssetItem";
import Employee from "../models/Employee";
import SupportTicket from "../models/SupportTicket";
import { readPagination } from "../utils/pagination";
import {
  readSupportTicketInput,
  readSupportTicketStatus,
} from "../utils/supportTicketValidation";
import { employeeAssignmentFilter } from "../utils/hrEmployeeAccess";

export const listSupportTickets = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const isEmployee = req.user.role === "employee";
  if (isEmployee && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const filter = {
    tenantId: req.user.tenantId,
    ...(isEmployee && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
  };
  const [items, total] = await Promise.all([
    SupportTicket.find(filter)
      .populate({ path: "employeeId", select: "name employeeCode" })
      .populate({ path: "assetId", select: "assetName assetTag category" })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    SupportTicket.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
};

export const createSupportTicket = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (req.user.role !== "employee" || !employeeId) {
    throw {
      statusCode: 403,
      message: "Only employees with a linked profile can create a support ticket",
    };
  }
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
    status: "ACTIVE",
  });
  if (!employee) {
    throw {
      statusCode: 403,
      message: "An active employee profile is required to create a support ticket",
    };
  }

  const { issueType, title, description, assetId } = readSupportTicketInput(
    req.body,
  );
  if (assetId) {
    const assignedAsset = await AssetItem.findOne({
      _id: assetId,
      tenantId: req.user.tenantId,
      employeeId,
      status: "ASSIGNED",
    });
    if (!assignedAsset) {
      throw {
        statusCode: 400,
        message: "Select an asset currently assigned to you",
      };
    }
  }
  const ticket = await SupportTicket.create({
    tenantId: req.user.tenantId,
    employeeId,
    issueType,
    title,
    description,
    ...(assetId && { assetId }),
    status: "OPEN",
    createdBy: req.user.userId,
  });
  res.status(201).json({ success: true, data: ticket });
};

export const updateSupportTicketStatus = async (req, res) => {
  const status = readSupportTicketStatus(req.body?.status);
  const ticket = await SupportTicket.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      ...employeeAssignmentFilter(req.user),
    },
    { $set: { status, updatedBy: req.user.userId } },
    { new: true, runValidators: true },
  );
  if (!ticket) {
    throw { statusCode: 404, message: "Support ticket not found" };
  }
  res.status(200).json({ success: true, data: ticket });
};
