import LeaveBalance from "../models/LeaveBalance";
import { readPagination } from "../utils/pagination";

export const listLeaveBalances = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const filter = {
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && {
      employeeId: req.user.employeeId,
      year: new Date().getFullYear(),
    }),
  };
  const items = await LeaveBalance.find(filter)
    .populate("leaveTypeId", "name")
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await LeaveBalance.countDocuments(filter);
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

export const getLeaveBalance = async (req, res) => {
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const balance = await LeaveBalance.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
  }).populate("leaveTypeId", "name");
  if (!balance) {
    throw { statusCode: 404, message: "Leave balance not found" };
  }
  res.status(200).json({ success: true, data: balance });
};
