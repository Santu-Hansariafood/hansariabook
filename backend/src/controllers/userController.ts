import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import User from "../models/User";
import Employee from "../models/Employee";
import { readPagination } from "../utils/pagination";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import { assertEmployeeAccess, getAssignedEmployeeIds } from "../utils/hrEmployeeAccess";

const readAssignedEmployeeIds = async (value, tenantId) => {
  if (!Array.isArray(value)) {
    throw { statusCode: 400, message: "employeeIds must be an array" };
  }
  if (
    value.some(
      (id) => typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id),
    )
  ) {
    throw { statusCode: 400, message: "employeeIds must contain valid IDs" };
  }
  const ids = [...new Set(value)];
  const matchingEmployees = await Employee.countDocuments({
    _id: { $in: ids },
    tenantId,
  });
  if (matchingEmployees !== ids.length) {
    throw {
      statusCode: 400,
      message: "Choose employees from this company only",
    };
  }
  return ids;
};

export const listUsers = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const companyFilter = {
    $or: [
      { tenantId: req.user.tenantId },
      { role: "hr" as const, tenantIds: req.user.tenantId },
    ],
  };
  const employeeVisibilityFilter =
    req.user.role === "hr"
      ? {
          $or: [
            { role: "admin" as const },
            { role: "hr" as const },
            {
              role: "employee" as const,
              employeeId: { $in: req.user.employeeIds ?? [] },
            },
          ],
        }
      : undefined;
  const filter = employeeVisibilityFilter
    ? { $and: [companyFilter, employeeVisibilityFilter] }
    : companyFilter;
  const items = await User.find(filter)
    .select("-password -employeeAssignments")
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await User.countDocuments(filter);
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

export const listHrUsers = async (req, res) => {
  const users = await User.find({
    role: "hr",
    $or: [
      { tenantId: req.user.tenantId },
      { tenantIds: req.user.tenantId },
    ],
  })
    .select("name email isActive createdAt employeeAssignments")
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({
    success: true,
    data: users.map((user) => ({
      _id: user._id,
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      createdAt: user.createdAt,
      employeeIds: getAssignedEmployeeIds(user, req.user.tenantId),
    })),
  });
};

export const listAssignableEmployees = async (req, res) => {
  const employees = await Employee.find({ tenantId: req.user.tenantId })
    .select("_id name employeeCode")
    .sort({ name: 1, employeeCode: 1 })
    .lean();
  res.status(200).json({ success: true, data: employees });
};

export const createHrUser = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  if (!req.user.tenantId) {
    throw {
      statusCode: 403,
      message: "An HR account must be assigned to a company",
    };
  }
  const employeeIds = await readAssignedEmployeeIds(
    req.body?.employeeIds ?? [],
    req.user.tenantId,
  );
  if (!name || name.length > 120 || !isValidEmailAddress(email)) {
    throw {
      statusCode: 400,
      message: "Enter an HR name and valid email address",
    };
  }
  if (await User.exists({ email })) {
    throw {
      statusCode: 409,
      message: "An account with this email already exists",
    };
  }
  try {
    const user = await User.create({
      tenantId: req.user.tenantId,
      tenantIds: [req.user.tenantId],
      name,
      email,
      password: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
      role: "hr",
      isActive: true,
      createdBy: req.user.userId,
      employeeAssignments: {
        [req.user.tenantId]: employeeIds,
      },
    });
    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        tenantId: user.tenantId,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        employeeIds,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw {
        statusCode: 409,
        message: "An account with this email already exists",
      };
    }
    throw error;
  }
};

export const updateHrEmployeeAssignments = async (req, res) => {
  if (!req.user.tenantId) {
    throw {
      statusCode: 403,
      message: "An HR account must be assigned to a company",
    };
  }
  const employeeIds = await readAssignedEmployeeIds(
    req.body?.employeeIds,
    req.user.tenantId,
  );
  const user = await User.findOneAndUpdate(
    {
      _id: req.params.id,
      role: "hr",
      $or: [
        { tenantId: req.user.tenantId },
        { tenantIds: req.user.tenantId },
      ],
    },
    {
      $set: {
        [`employeeAssignments.${req.user.tenantId}`]: employeeIds,
        updatedBy: req.user.userId,
      },
    },
    { new: true },
  ).select("name email employeeAssignments");
  if (!user) {
    throw { statusCode: 404, message: "HR account not found" };
  }
  res.status(200).json({
    success: true,
    data: {
      _id: user._id,
      name: user.name,
      email: user.email,
      employeeIds: getAssignedEmployeeIds(user, req.user.tenantId),
    },
  });
};

export const getUser = async (req, res) => {
  const user = await User.findOne({
    _id: req.params.id,
    $or: [
      { tenantId: req.user.tenantId },
      { role: "hr", tenantIds: req.user.tenantId },
    ],
  }).select("-password -employeeAssignments");
  if (!user) {
    throw { statusCode: 404, message: "User not found" };
  }
  if (user.role === "employee") {
    assertEmployeeAccess(req.user, user.employeeId);
  }
  res.status(200).json({ success: true, data: user });
};

export const updateUser = async (req, res) => {
  const { name, email, role } = req.body;
  if (email !== undefined && !isValidEmailAddress(email)) {
    throw { statusCode: 400, message: "A valid email address is required" };
  }
  if (role === "superadmin") {
    throw {
      statusCode: 403,
      message: "Tenant administrators cannot assign the superadmin role",
    };
  }
  if (role !== undefined && !["admin", "hr", "employee"].includes(role)) {
    throw { statusCode: 400, message: "Role must be admin, hr, or employee" };
  }
  const updates = {
    ...(name !== undefined && { name }),
    ...(email !== undefined && { email: email.trim().toLowerCase() }),
    ...(role !== undefined && { role }),
    updatedBy: req.user.userId,
  };
  const user = await User.findOneAndUpdate(
    {
      _id: req.params.id,
      $or: [
        { tenantId: req.user.tenantId },
        { role: "hr", tenantIds: req.user.tenantId },
      ],
    },
    { $set: updates },
    { new: true, runValidators: true },
  ).select("-password -employeeAssignments");
  if (!user) {
    throw { statusCode: 404, message: "User not found" };
  }
  res.status(200).json({ success: true, data: user });
};

export const deleteUser = async (req, res) => {
  const user = await User.findOneAndUpdate(
    {
      _id: req.params.id,
      $or: [
        { tenantId: req.user.tenantId },
        { role: "hr", tenantIds: req.user.tenantId },
      ],
    },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!user) {
    throw { statusCode: 404, message: "User not found" };
  }
  res.status(200).json({ success: true, message: "User deleted successfully" });
};
