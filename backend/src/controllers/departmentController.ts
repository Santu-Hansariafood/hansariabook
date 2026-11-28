import Department from "../models/Department";
import Branch from "../models/Branch";
import { readPagination } from "../utils/pagination";

export const listDepartments = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await Department.find(filter).skip(offset).limit(limit).lean();
  const total = await Department.countDocuments(filter);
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

export const createDepartment = async (req, res) => {
  const { name, branchId } = req.body;
  if (!name) {
    throw { statusCode: 400, message: "Department name is required" };
  }
  if (
    branchId &&
    !(await Branch.exists({
      _id: branchId,
      tenantId: req.user.tenantId,
      isActive: true,
    }))
  ) {
    throw {
      statusCode: 400,
      message: "Select an active branch in your workspace",
    };
  }
  const departmentData = {
    tenantId: req.user.tenantId,
    name,
    isActive: true,
    createdBy: req.user.userId,
    ...(branchId && { branchId }),
  };
  const department = await Department.create(departmentData);
  res.status(201).json({ success: true, data: department });
};

export const getDepartment = async (req, res) => {
  const department = await Department.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!department) {
    throw { statusCode: 404, message: "Department not found" };
  }
  res.status(200).json({ success: true, data: department });
};

export const updateDepartment = async (req, res) => {
  const { name, branchId } = req.body;
  if (
    branchId &&
    !(await Branch.exists({
      _id: branchId,
      tenantId: req.user.tenantId,
      isActive: true,
    }))
  ) {
    throw {
      statusCode: 400,
      message: "Select an active branch in your workspace",
    };
  }
  const updates = {
    ...(name && { name }),
    ...(branchId && { branchId }),
    updatedBy: req.user.userId,
  };
  const department = await Department.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!department) {
    throw { statusCode: 404, message: "Department not found" };
  }
  res.status(200).json({ success: true, data: department });
};

export const deleteDepartment = async (req, res) => {
  const department = await Department.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!department) {
    throw { statusCode: 404, message: "Department not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Department deleted successfully" });
};
