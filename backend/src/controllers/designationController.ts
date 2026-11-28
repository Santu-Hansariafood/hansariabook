import Designation from "../models/Designation";
import Department from "../models/Department";
import { readPagination } from "../utils/pagination";

export const listDesignations = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await Designation.find(filter).skip(offset).limit(limit).lean();
  const total = await Designation.countDocuments(filter);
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

export const createDesignation = async (req, res) => {
  const { title, departmentId } = req.body;
  if (!title) {
    throw { statusCode: 400, message: "Designation title is required" };
  }
  if (
    departmentId &&
    !(await Department.exists({
      _id: departmentId,
      tenantId: req.user.tenantId,
      isActive: true,
    }))
  ) {
    throw {
      statusCode: 400,
      message: "Select an active department in your workspace",
    };
  }
  const designationData = {
    tenantId: req.user.tenantId,
    title,
    isActive: true,
    createdBy: req.user.userId,
    ...(departmentId && { departmentId }),
  };
  const designation = await Designation.create(designationData);
  res.status(201).json({ success: true, data: designation });
};

export const getDesignation = async (req, res) => {
  const designation = await Designation.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!designation) {
    throw { statusCode: 404, message: "Designation not found" };
  }
  res.status(200).json({ success: true, data: designation });
};

export const updateDesignation = async (req, res) => {
  const { title, departmentId } = req.body;
  if (
    departmentId &&
    !(await Department.exists({
      _id: departmentId,
      tenantId: req.user.tenantId,
      isActive: true,
    }))
  ) {
    throw {
      statusCode: 400,
      message: "Select an active department in your workspace",
    };
  }
  const updates = {
    ...(title && { title }),
    ...(departmentId && { departmentId }),
    updatedBy: req.user.userId,
  };
  const designation = await Designation.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!designation) {
    throw { statusCode: 404, message: "Designation not found" };
  }
  res.status(200).json({ success: true, data: designation });
};

export const deleteDesignation = async (req, res) => {
  const designation = await Designation.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!designation) {
    throw { statusCode: 404, message: "Designation not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Designation deleted successfully" });
};
