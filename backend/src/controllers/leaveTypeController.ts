import LeaveType from "../models/LeaveType";
import { readPagination } from "../utils/pagination";
import { normalizeCarryForwardSettings } from "../utils/leaveBalanceRules";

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
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof code !== "string" ||
    !/^[A-Z0-9_-]{1,20}$/i.test(code.trim()) ||
    typeof defaultDaysPerYear !== "number" ||
    !Number.isFinite(defaultDaysPerYear) ||
    defaultDaysPerYear < 0 ||
    defaultDaysPerYear > 365
  ) {
    throw {
      statusCode: 400,
      message:
        "Enter a leave name, valid code, and default days between 0 and 365",
    };
  }
  const carryForwardSettings = normalizeCarryForwardSettings(
    req.body.carryForwardEnabled,
    req.body.maxCarryForwardDays,
  );
  const leaveTypeData = {
    tenantId: req.user.tenantId,
    name: name.trim(),
    code: code.trim().toUpperCase(),
    defaultDaysPerYear,
    ...carryForwardSettings,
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
  const existing = await LeaveType.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!existing) {
    throw { statusCode: 404, message: "Leave type not found" };
  }
  if (
    name !== undefined &&
    (typeof name !== "string" || !name.trim() || name.trim().length > 80)
  ) {
    throw { statusCode: 400, message: "Enter a valid leave type name" };
  }
  if (
    code !== undefined &&
    (typeof code !== "string" || !/^[A-Z0-9_-]{1,20}$/i.test(code.trim()))
  ) {
    throw { statusCode: 400, message: "Enter a valid leave type code" };
  }
  if (
    defaultDaysPerYear !== undefined &&
    (typeof defaultDaysPerYear !== "number" ||
      !Number.isFinite(defaultDaysPerYear) ||
      defaultDaysPerYear < 0 ||
      defaultDaysPerYear > 365)
  ) {
    throw {
      statusCode: 400,
      message: "Default days per year must be between 0 and 365",
    };
  }
  const hasCarryForwardUpdate =
    req.body.carryForwardEnabled !== undefined ||
    req.body.maxCarryForwardDays !== undefined;
  const carryForwardSettings = hasCarryForwardUpdate
    ? normalizeCarryForwardSettings(
        req.body.carryForwardEnabled ?? existing.carryForwardEnabled,
        req.body.maxCarryForwardDays ?? existing.maxCarryForwardDays,
      )
    : undefined;
  const updates = {
    ...(name !== undefined && { name: name.trim() }),
    ...(code !== undefined && { code: code.trim().toUpperCase() }),
    ...(defaultDaysPerYear !== undefined && { defaultDaysPerYear }),
    ...(carryForwardSettings ?? {}),
    updatedBy: req.user.userId,
  };
  const leaveType = await LeaveType.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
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
