import LeaveBalance from "../models/LeaveBalance";
import Employee from "../models/Employee";
import LeaveType from "../models/LeaveType";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";
import {
  calculateCarryForwardDays,
  calculateLeaveRemaining,
} from "../utils/leaveBalanceRules";

const readYear = (value: unknown, label: string) => {
  const year = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw { statusCode: 400, message: `${label} must be a valid year` };
  }
  return year;
};

export const listLeaveBalances = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const year =
    req.query.year === undefined
      ? undefined
      : readYear(req.query.year, "Year");
  const filter = {
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && {
      employeeId: req.user.employeeId,
      year: year ?? new Date().getFullYear(),
    }),
    ...(req.user.role !== "employee" && year !== undefined && { year }),
    ...employeeAssignmentFilter(req.user),
  };
  const items = await LeaveBalance.find(filter)
    .populate("leaveTypeId", "name")
    .sort({ year: -1, createdAt: -1 })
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
    ...employeeAssignmentFilter(req.user),
  }).populate("leaveTypeId", "name");
  if (!balance) {
    throw { statusCode: 404, message: "Leave balance not found" };
  }
  res.status(200).json({ success: true, data: balance });
};

export const assignLeaveBalance = async (req, res) => {
  const { employeeId, leaveTypeId, allotted } = req.body;
  if (
    typeof employeeId !== "string" ||
    !/^[a-f\d]{24}$/i.test(employeeId) ||
    typeof leaveTypeId !== "string" ||
    !/^[a-f\d]{24}$/i.test(leaveTypeId)
  ) {
    throw {
      statusCode: 400,
      message: "Select a valid employee and leave type",
    };
  }
  const year = readYear(req.body.year, "Year");
  if (
    typeof allotted !== "number" ||
    !Number.isFinite(allotted) ||
    allotted < 0 ||
    allotted > 365
  ) {
    throw {
      statusCode: 400,
      message: "Assigned leave days must be between 0 and 365",
    };
  }
  assertEmployeeAccess(req.user, employeeId);

  const [employee, leaveType] = await Promise.all([
    Employee.findOne({
      _id: employeeId,
      tenantId: req.user.tenantId,
      isActive: true,
    }).select("_id"),
    LeaveType.findOne({
      _id: leaveTypeId,
      tenantId: req.user.tenantId,
      isActive: true,
    }).select("carryForwardEnabled maxCarryForwardDays"),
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

  const [existingBalance, previousBalance] = await Promise.all([
    LeaveBalance.findOne({
      tenantId: req.user.tenantId,
      employeeId,
      leaveTypeId,
      year,
    }),
    year > 2000
      ? LeaveBalance.findOne({
          tenantId: req.user.tenantId,
          employeeId,
          leaveTypeId,
          year: year - 1,
          isActive: true,
        }).select("remaining")
      : Promise.resolve(null),
  ]);
  const carryForwarded = calculateCarryForwardDays(
    Number(previousBalance?.remaining ?? 0),
    Boolean(leaveType.carryForwardEnabled),
    Number(leaveType.maxCarryForwardDays ?? 0),
  );
  const used = Number(existingBalance?.used ?? 0);
  const remaining = calculateLeaveRemaining(allotted, carryForwarded, used);
  if (remaining < 0) {
    throw {
      statusCode: 400,
      message:
        "Assigned and carried-forward days cannot be less than leave already used",
    };
  }

  const balance =
    existingBalance ??
    new LeaveBalance({
      tenantId: req.user.tenantId,
      employeeId,
      leaveTypeId,
      year,
      used: 0,
      isActive: true,
      createdBy: req.user.userId,
    });
  balance.allotted = allotted;
  balance.carryForwarded = carryForwarded;
  balance.remaining = remaining;
  balance.isActive = true;
  balance.updatedBy = req.user.userId;
  await balance.save();

  res.status(existingBalance ? 200 : 201).json({ success: true, data: balance });
};
