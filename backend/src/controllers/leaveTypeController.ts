import LeaveType from "../models/LeaveType";
import { readPagination } from "../utils/pagination";

export const listLeaveTypes = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await LeaveType.find(filter).skip(offset).limit(limit).lean();
  const total = await LeaveType.countDocuments(filter);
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

export const createLeaveType = async (req, res) => {
  const { name, code, defaultDaysPerYear } = req.body;
  if (!name || !code || defaultDaysPerYear === undefined) {
    throw {
      statusCode: 400,
      message: "name, code, and defaultDaysPerYear are required",
    };
  }
  const leaveTypeData = {
    tenantId: req.user.tenantId,
    name,
    code,
    defaultDaysPerYear,
    isActive: true,
    createdBy: req.user.userId,
  };
  const leaveType = await LeaveType.create(leaveTypeData);
  res.status(201).json({ success: true, data: leaveType });
};

export const getLeaveType = async (req, res) => {
  const leaveType = await LeaveType.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!leaveType) {
    throw { statusCode: 404, message: "Leave type not found" };
  }
  res.status(200).json({ success: true, data: leaveType });
};

export const updateLeaveType = async (req, res) => {
  const { name, code, defaultDaysPerYear } = req.body;
  const updates = {
    ...(name && { name }),
    ...(code && { code }),
    ...(defaultDaysPerYear !== undefined && { defaultDaysPerYear }),
    updatedBy: req.user.userId,
  };
  const leaveType = await LeaveType.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!leaveType) {
    throw { statusCode: 404, message: "Leave type not found" };
  }
  res.status(200).json({ success: true, data: leaveType });
};

export const deleteLeaveType = async (req, res) => {
  const leaveType = await LeaveType.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!leaveType) {
    throw { statusCode: 404, message: "Leave type not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Leave type deleted successfully" });
};
