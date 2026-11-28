import Branch from "../models/Branch";
import { readPagination } from "../utils/pagination";

export const listBranches = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await Branch.find(filter).skip(offset).limit(limit).lean();
  const total = await Branch.countDocuments(filter);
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

export const createBranch = async (req, res) => {
  const { name, address, city } = req.body;
  if (!name) {
    throw { statusCode: 400, message: "Branch name is required" };
  }
  const branchData = {
    tenantId: req.user.tenantId,
    name,
    isActive: true,
    createdBy: req.user.userId,
    ...(address && { address }),
    ...(city && { city }),
  };
  const branch = await Branch.create(branchData);
  res.status(201).json({ success: true, data: branch });
};

export const getBranch = async (req, res) => {
  const branch = await Branch.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!branch) {
    throw { statusCode: 404, message: "Branch not found" };
  }
  res.status(200).json({ success: true, data: branch });
};

export const updateBranch = async (req, res) => {
  const { name, address, city } = req.body;
  const updates = {
    ...(name && { name }),
    ...(address && { address }),
    ...(city && { city }),
    updatedBy: req.user.userId,
  };
  const branch = await Branch.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!branch) {
    throw { statusCode: 404, message: "Branch not found" };
  }
  res.status(200).json({ success: true, data: branch });
};

export const deleteBranch = async (req, res) => {
  const branch = await Branch.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!branch) {
    throw { statusCode: 404, message: "Branch not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Branch deleted successfully" });
};
