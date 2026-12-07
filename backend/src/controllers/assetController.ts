import mongoose from "mongoose";
import AssetItem from "../models/AssetItem";
import AssetRequest from "../models/AssetRequest";
import Employee from "../models/Employee";
import { sendEmail } from "../services/emailService";
import { renderBrandedEmail, renderDetailRows } from "../utils/emailLayout";
import { escapeHtml } from "../utils/html";
import {
  readAssetName,
  readAssetRequestInput,
  readAssetStockInput,
  readAssetUpdateInput,
} from "../utils/assetValidation";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";

const getAssetKey = (value: string) => value.toLocaleLowerCase("en");

const assertAssetAssignmentAccess = async (req, assetId) => {
  if (req.user.role !== "hr") return;
  const asset = await AssetItem.findOne({
    _id: assetId,
    tenantId: req.user.tenantId,
  }).select("employeeId");
  if (asset?.employeeId) assertEmployeeAccess(req.user, asset.employeeId);
};

const getEmployeeOrThrow = async (tenantId, employeeId: string) => {
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId,
    isActive: true,
    status: "ACTIVE",
  });
  if (!employee) {
    throw {
      statusCode: 400,
      message: "Select an active employee in your workspace",
    };
  }
  if (!employee.email?.trim()) {
    throw {
      statusCode: 409,
      message: "Add an email address to the employee profile before assigning an asset",
    };
  }
  return employee;
};

const formatIssueDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(date);

const createAssignmentEmail = (asset, employee) => ({
  to: employee.email.trim(),
  subject: `Asset assigned: ${asset.assetName}`,
  text: [
    `Congratulations, ${employee.name}! You have been issued: ${asset.assetName}.`,
    "",
    `Model number: ${asset.modelNumber || "—"}`,
    `Company name: ${asset.companyName || "—"}`,
    `Category: ${asset.category}`,
    `IMEI number: ${asset.imeiNumber || "—"}`,
    `Asset tag: ${asset.assetTag}`,
    `Issue date: ${formatIssueDate(asset.issuedAt)}`,
    "",
    "Please reach out to HR if any detail looks incorrect.",
    "",
    "Thank you.",
  ].join("\n"),
  html: renderBrandedEmail({
    eyebrow: "Asset assigned",
    heading: asset.assetName,
    preheader: `${asset.assetName} has been assigned to you`,
    bodyHtml: [
      `<p style="margin:0">Congratulations, ${escapeHtml(employee.name)}! You have been issued: ${escapeHtml(asset.assetName)}.</p>`,
      renderDetailRows([
        { label: "Asset", value: asset.assetName },
        { label: "Model number", value: asset.modelNumber || "—" },
        { label: "Company name", value: asset.companyName || "—" },
        { label: "Category", value: asset.category },
        { label: "IMEI number", value: asset.imeiNumber || "—" },
        { label: "Asset tag", value: asset.assetTag },
        { label: "Issue date", value: formatIssueDate(asset.issuedAt) },
      ]),
      `<p style="margin:18px 0 0">Please reach out to HR if any detail looks incorrect.</p>`,
      `<p style="margin:18px 0 0">Thank you.</p>`,
    ].join(""),
    footerHtml: "Hansaria Book · HR Team",
  }),
});

const createAssignmentEmailPreview = (asset, employee) => ({
  assetId: String(asset._id),
  ...(asset.emailSentAt && { emailSentAt: asset.emailSentAt }),
  ...createAssignmentEmail(asset, employee),
});

const sendAssignmentEmail = async (asset, employee) => {
  const message = createAssignmentEmail(asset, employee);
  try {
    await sendEmail(message);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Email delivery failed";
    await AssetItem.updateOne(
      { _id: asset._id, tenantId: asset.tenantId },
      { $set: { emailLastError: message.slice(0, 1000) } },
    );
    console.error(`Asset assignment email failed for asset ${asset._id}:`, error);
    return false;
  }

  await AssetItem.updateOne(
    { _id: asset._id, tenantId: asset.tenantId },
    { $set: { emailSentAt: new Date() }, $unset: { emailLastError: 1 } },
  );
  return true;
};

const populateAsset = (query) =>
  query.populate({ path: "employeeId", select: "name employeeCode email" });

export const listAssets = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  if (req.user.role === "hr") {
    Object.assign(filter, {
      $or: [
        { status: "AVAILABLE" },
        { employeeId: { $in: req.user.employeeIds ?? [] } },
      ],
    });
  }
  if (req.query.status !== undefined) {
    const status =
      typeof req.query.status === "string"
        ? req.query.status.toUpperCase()
        : "";
    if (!["AVAILABLE", "ASSIGNED", "RETIRED"].includes(status)) {
      throw {
        statusCode: 400,
        message: "Status must be AVAILABLE, ASSIGNED, or RETIRED",
      };
    }
    Object.assign(filter, { status });
  }

  const [items, total] = await Promise.all([
    populateAsset(AssetItem.find(filter))
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    AssetItem.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
};

export const listMyAssets = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (!employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const { page, limit, offset } = readPagination(req.query);
  const filter = {
    tenantId: req.user.tenantId,
    employeeId,
    status: "ASSIGNED" as const,
  };
  const [items, total] = await Promise.all([
    AssetItem.find(filter)
      .sort({ issuedAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    AssetItem.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
};

export const getAvailableStock = async (req, res) => {
  const items = await AssetItem.aggregate([
    {
      $match: {
        tenantId: new mongoose.Types.ObjectId(req.user.tenantId),
        status: "AVAILABLE",
        modelNumber: { $type: "string", $ne: "" },
        companyName: { $type: "string", $ne: "" },
        imeiNumber: { $type: "string", $ne: "" },
      },
    },
    {
      $group: {
        _id: {
          assetKey: "$assetKey",
          assetName: "$assetName",
          category: "$category",
          modelNumber: "$modelNumber",
          companyName: "$companyName",
        },
        available: { $sum: 1 },
        units: {
          $push: {
            _id: "$_id",
            assetTag: "$assetTag",
            imeiNumber: "$imeiNumber",
          },
        },
      },
    },
    { $sort: { "_id.assetName": 1, "_id.category": 1 } },
    {
      $project: {
        _id: 0,
        assetKey: "$_id.assetKey",
        assetName: "$_id.assetName",
        category: "$_id.category",
        modelNumber: "$_id.modelNumber",
        companyName: "$_id.companyName",
        available: 1,
        units: 1,
      },
    },
  ]);
  res.status(200).json({ success: true, data: { items } });
};

export const getAssetCategories = async (req, res) => {
  const categories = await AssetItem.distinct("category", {
    tenantId: req.user.tenantId,
  });
  res.status(200).json({
    success: true,
    data: { items: categories.sort((left, right) => left.localeCompare(right)) },
  });
};

export const createAssetStock = async (req, res) => {
  const {
    assetName,
    modelNumber,
    companyName,
    category,
    imeiNumbers,
    quantity,
  } = readAssetStockInput(req.body);

  const assetKey = getAssetKey(assetName);
  const existingStock = await AssetItem.exists({
    tenantId: req.user.tenantId,
    assetKey,
  });
  if (existingStock) {
    throw {
      statusCode: 409,
      message: "A stock item with this name already exists in your workspace",
    };
  }
  const items = await AssetItem.insertMany(
    Array.from({ length: quantity }, (_, index) => ({
      tenantId: req.user.tenantId,
      assetName,
      assetKey,
      modelNumber,
      companyName,
      category,
      imeiNumber: imeiNumbers[index],
      assetTag: `AST-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
      status: "AVAILABLE",
      createdBy: req.user.userId,
    })),
  );
  res.status(201).json({
    success: true,
    data: { added: items.length, items },
    message: `${items.length} asset${items.length === 1 ? "" : "s"} added to stock`,
  });
};

export const updateAsset = async (req, res) => {
  await assertAssetAssignmentAccess(req, req.params.id);
  const {
    assetName,
    assetKey,
    modelNumber,
    companyName,
    category,
    imeiNumber,
  } = readAssetUpdateInput(req.body);
  const currentAsset = await AssetItem.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    status: { $in: ["AVAILABLE", "ASSIGNED"] },
  }).select("assetKey");
  if (!currentAsset) {
    throw {
      statusCode: 404,
      message: "Editable asset not found in this workspace",
    };
  }
  if (currentAsset.assetKey !== assetKey) {
    const existingStock = await AssetItem.exists({
      tenantId: req.user.tenantId,
      assetKey,
    });
    if (existingStock) {
      throw {
        statusCode: 409,
        message: "A stock item with this name already exists in your workspace",
      };
    }
  }
  const asset = await AssetItem.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      status: { $in: ["AVAILABLE", "ASSIGNED"] },
    },
    {
      $set: {
        assetName,
        assetKey,
        modelNumber,
        companyName,
        category,
        imeiNumber,
        updatedBy: req.user.userId,
      },
    },
    { new: true, runValidators: true },
  );
  if (!asset) {
    throw {
      statusCode: 404,
      message: "Editable asset not found in this workspace",
    };
  }
  res.status(200).json({ success: true, data: asset });
};

export const deleteAvailableAsset = async (req, res) => {
  await assertAssetAssignmentAccess(req, req.params.id);
  const asset = await AssetItem.findOneAndDelete({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    status: "AVAILABLE",
  });
  if (!asset) {
    const existing = await AssetItem.findOne({
      _id: req.params.id,
      tenantId: req.user.tenantId,
    }).select("status");
    if (!existing) {
      throw { statusCode: 404, message: "Asset not found in this workspace" };
    }
    throw {
      statusCode: 409,
      message: "Only available stock can be deleted; assigned assets must be retired",
    };
  }
  res.status(200).json({ success: true, message: "Asset removed from stock" });
};

export const retireAssignedAsset = async (req, res) => {
  await assertAssetAssignmentAccess(req, req.params.id);
  const asset = await AssetItem.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      status: "ASSIGNED",
    },
    { $set: { status: "RETIRED", updatedBy: req.user.userId } },
    { new: true, runValidators: true },
  );
  if (!asset) {
    throw {
      statusCode: 409,
      message: "Only an assigned asset can be retired",
    };
  }
  res.status(200).json({ success: true, data: asset });
};

export const assignAsset = async (req, res) => {
  const employeeId =
    typeof req.body?.employeeId === "string" ? req.body.employeeId : "";
  const assetId =
    typeof req.body?.assetId === "string" ? req.body.assetId : "";
  if (!employeeId) {
    throw { statusCode: 400, message: "employeeId is required" };
  }
  if (!mongoose.Types.ObjectId.isValid(assetId)) {
    throw { statusCode: 400, message: "Select a valid stock item to assign" };
  }
  const selectedAsset = await AssetItem.findOne({
    _id: assetId,
    tenantId: req.user.tenantId,
    status: "AVAILABLE",
  }).select("modelNumber companyName imeiNumber");
  if (!selectedAsset) {
    throw {
      statusCode: 409,
      message: "This stock item is no longer available to assign",
    };
  }
  if (
    !selectedAsset.modelNumber?.trim() ||
    !selectedAsset.companyName?.trim() ||
    !selectedAsset.imeiNumber?.trim()
  ) {
    throw {
      statusCode: 409,
      message: "Complete the required asset details before assigning this stock item",
    };
  }
  assertEmployeeAccess(req.user, employeeId);
  const employee = await getEmployeeOrThrow(req.user.tenantId, employeeId);
  const issuedAt = new Date();
  const asset = await AssetItem.findOneAndUpdate(
    {
      _id: assetId,
      tenantId: req.user.tenantId,
      status: "AVAILABLE",
      modelNumber: { $type: "string", $ne: "" },
      companyName: { $type: "string", $ne: "" },
      imeiNumber: { $type: "string", $ne: "" },
    },
    {
      $set: {
        status: "ASSIGNED",
        employeeId: employee._id,
        issuedAt,
        issuedBy: req.user.userId,
        updatedBy: req.user.userId,
      },
      $unset: { emailSentAt: 1, emailLastError: 1 },
    },
    { new: true, sort: { createdAt: 1 }, runValidators: true },
  );
  if (!asset) {
    throw {
      statusCode: 409,
      message: "This stock item is no longer available to assign",
    };
  }

  const assetDetails = {
    ...asset.toObject(),
    employeeId: {
      _id: employee._id,
      name: employee.name,
      employeeCode: employee.employeeCode,
      email: employee.email,
    },
  };
  res.status(200).json({
    success: true,
    data: {
      asset: assetDetails,
      emailPreview: createAssignmentEmailPreview(asset, employee),
    },
    message: "Asset assigned. Review the notification before sending.",
  });
};

export const getAssetEmailPreview = async (req, res) => {
  const asset = await AssetItem.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    status: "ASSIGNED",
    ...employeeAssignmentFilter(req.user),
  });
  if (!asset?.employeeId) {
    throw { statusCode: 404, message: "Assigned asset not found" };
  }
  const employee = await Employee.findOne({
    _id: asset.employeeId,
    tenantId: req.user.tenantId,
  });
  if (!employee?.email?.trim()) {
    throw {
      statusCode: 409,
      message: "Add an email address to the employee profile before sending",
    };
  }
  res.status(200).json({
    success: true,
    data: { emailPreview: createAssignmentEmailPreview(asset, employee) },
  });
};

export const resendAssetEmail = async (req, res) => {
  const asset = await AssetItem.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    status: "ASSIGNED",
    ...employeeAssignmentFilter(req.user),
  });
  if (!asset?.employeeId) {
    throw { statusCode: 404, message: "Assigned asset not found" };
  }
  const employee = await Employee.findOne({
    _id: asset.employeeId,
    tenantId: req.user.tenantId,
  });
  if (!employee?.email?.trim()) {
    throw {
      statusCode: 409,
      message: "Add an email address to the employee profile before sending",
    };
  }
  const emailSent = await sendAssignmentEmail(asset, employee);
  if (!emailSent) {
    throw {
      statusCode: 502,
      message: "Asset is assigned, but the notification email could not be sent",
    };
  }
  res.status(200).json({
    success: true,
    message: `Asset notification emailed to ${employee.email.trim()}`,
  });
};

export const listAssetRequests = async (req, res) => {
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
    ...(typeof req.query.status === "string" && {
      status: req.query.status.toUpperCase(),
    }),
  };
  if (
    filter.status &&
    !["PENDING", "PROCESSING", "APPROVED", "REJECTED"].includes(filter.status)
  ) {
    throw {
      statusCode: 400,
      message: "Status must be PENDING, APPROVED, or REJECTED",
    };
  }
  const [items, total] = await Promise.all([
    AssetRequest.find(filter)
      .populate({ path: "employeeId", select: "name employeeCode" })
      .populate({ path: "existingAssetId", select: "assetName assetTag" })
      .populate({ path: "assignedAssetId", select: "assetName assetTag" })
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    AssetRequest.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
};

export const createAssetRequest = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Only employees with a linked profile can request assets",
    };
  }
  const { requestType, assetName, category, reason, existingAssetId } =
    readAssetRequestInput(req.body);

  const request: {
    tenantId: string;
    employeeId: string;
    requestType: "NEW" | "REPLACEMENT";
    assetName: string;
    assetKey: string;
    category: string;
    reason: string;
    createdBy: string;
    existingAssetId?: mongoose.Types.ObjectId;
  } = {
    tenantId: req.user.tenantId,
    employeeId: req.user.employeeId,
    requestType,
    assetName,
    assetKey: getAssetKey(assetName),
    category,
    reason,
    createdBy: req.user.userId,
  };
  if (requestType === "REPLACEMENT") {
    const existingAsset = await AssetItem.findOne({
      _id: existingAssetId,
      tenantId: req.user.tenantId,
      employeeId: req.user.employeeId,
      status: "ASSIGNED",
    });
    if (!existingAsset) {
      throw {
        statusCode: 400,
        message: "Select an asset currently assigned to you",
      };
    }
    request.existingAssetId = existingAsset._id;
  }
  const created = await AssetRequest.create(request);
  res.status(201).json({ success: true, data: created });
};

export const reviewAssetRequest = async (req, res) => {
  const decision =
    typeof req.body?.decision === "string"
      ? req.body.decision.toUpperCase()
      : "";
  const reviewNote =
    typeof req.body?.reviewNote === "string" ? req.body.reviewNote.trim() : "";
  if (!["APPROVE", "REJECT"].includes(decision)) {
    throw { statusCode: 400, message: "Decision must be APPROVE or REJECT" };
  }
  if (reviewNote.length > 1000) {
    throw {
      statusCode: 400,
      message: "Review note must be 1000 characters or fewer",
    };
  }

  if (decision === "REJECT") {
    const rejected = await AssetRequest.findOneAndUpdate(
      {
        _id: req.params.id,
        tenantId: req.user.tenantId,
        status: "PENDING",
        ...employeeAssignmentFilter(req.user),
      },
      {
        $set: {
          status: "REJECTED",
          reviewedBy: req.user.userId,
          reviewedAt: new Date(),
          reviewNote,
        },
      },
      { new: true },
    );
    if (!rejected) {
      throw {
        statusCode: 409,
        message: "This request was already reviewed or is not available",
      };
    }
    res.status(200).json({ success: true, data: rejected });
    return;
  }

  const request = await AssetRequest.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      status: "PENDING",
      ...employeeAssignmentFilter(req.user),
    },
    { $set: { status: "PROCESSING" } },
    { new: true },
  );
  if (!request) {
    throw {
      statusCode: 409,
      message: "This request was already reviewed or is not available",
    };
  }

  let assignedAsset = null;
  let returnedAsset = null;
  let returnedAssetWasReleased = false;
  let approvedRequest = null;
  let employee = null;
  const issuedAt = new Date();
  try {
    employee = await getEmployeeOrThrow(
      req.user.tenantId,
      request.employeeId.toString(),
    );
    if (request.requestType === "REPLACEMENT") {
      returnedAsset = await AssetItem.findOne({
        _id: request.existingAssetId,
        tenantId: req.user.tenantId,
        employeeId: request.employeeId,
        status: "ASSIGNED",
      }).lean();
      if (!returnedAsset) {
        throw {
          statusCode: 409,
          message: "The asset to replace is no longer assigned to this employee",
        };
      }
    }

    assignedAsset = await AssetItem.findOneAndUpdate(
      {
        tenantId: req.user.tenantId,
        assetKey: request.assetKey,
        ...(request.category && { category: request.category }),
        status: "AVAILABLE",
        modelNumber: { $type: "string", $ne: "" },
        companyName: { $type: "string", $ne: "" },
        imeiNumber: { $type: "string", $ne: "" },
      },
      {
        $set: {
          status: "ASSIGNED",
          employeeId: request.employeeId,
          issuedAt,
          issuedBy: req.user.userId,
          updatedBy: req.user.userId,
        },
        $unset: { emailSentAt: 1, emailLastError: 1 },
      },
      { new: true, sort: { createdAt: 1 } },
    );
    if (!assignedAsset) {
      throw {
        statusCode: 409,
        message: "No available stock item with complete details matches this request",
      };
    }

    if (returnedAsset) {
      const returnResult = await AssetItem.updateOne(
        {
          _id: returnedAsset._id,
          tenantId: req.user.tenantId,
          employeeId: request.employeeId,
          status: "ASSIGNED",
        },
        {
          $set: { status: "AVAILABLE", updatedBy: req.user.userId },
          $unset: {
            employeeId: 1,
            issuedAt: 1,
            issuedBy: 1,
            emailSentAt: 1,
            emailLastError: 1,
          },
        },
      );
      if (returnResult.modifiedCount !== 1) {
        throw {
          statusCode: 409,
          message: "The asset to replace changed while this request was being processed",
        };
      }
      returnedAssetWasReleased = true;
    }

    const approved = await AssetRequest.findOneAndUpdate(
      {
        _id: request._id,
        tenantId: req.user.tenantId,
        status: "PROCESSING",
      },
      {
        $set: {
          status: "APPROVED",
          assignedAssetId: assignedAsset._id,
          reviewedBy: req.user.userId,
          reviewedAt: new Date(),
          reviewNote,
        },
      },
      { new: true },
    );
    if (!approved) {
      throw new Error("Asset request approval could not be finalized");
    }
    approvedRequest = approved;
  } catch (error) {
    let rollbackFailed = false;
    if (assignedAsset) {
      const rollback = await AssetItem.updateOne(
        {
          _id: assignedAsset._id,
          tenantId: req.user.tenantId,
          employeeId: request.employeeId,
          status: "ASSIGNED",
          issuedAt,
        },
        {
          $set: { status: "AVAILABLE", updatedBy: req.user.userId },
          $unset: {
            employeeId: 1,
            issuedAt: 1,
            issuedBy: 1,
            emailSentAt: 1,
            emailLastError: 1,
          },
        },
      );
      rollbackFailed ||= rollback.modifiedCount !== 1;
    }
    if (returnedAssetWasReleased && returnedAsset && assignedAsset) {
      const restore = await AssetItem.updateOne(
        {
          _id: returnedAsset._id,
          tenantId: req.user.tenantId,
          status: "AVAILABLE",
          employeeId: { $exists: false },
        },
        {
          $set: {
            status: "ASSIGNED",
            employeeId: request.employeeId,
            issuedAt: returnedAsset.issuedAt,
            issuedBy: returnedAsset.issuedBy,
            updatedBy: req.user.userId,
            ...(returnedAsset.emailSentAt && {
              emailSentAt: returnedAsset.emailSentAt,
            }),
            ...(returnedAsset.emailLastError && {
              emailLastError: returnedAsset.emailLastError,
            }),
          },
        },
      );
      rollbackFailed ||= restore.modifiedCount !== 1;
    }
    const reset = await AssetRequest.updateOne(
      {
        _id: request._id,
        tenantId: req.user.tenantId,
        status: "PROCESSING",
      },
      { $set: { status: "PENDING" } },
    );
    rollbackFailed ||= reset.modifiedCount !== 1;
    if (rollbackFailed) {
      console.error(
        `Asset request rollback failed for request ${request._id}`,
        error,
      );
      throw {
        statusCode: 500,
        message:
          "Asset request processing failed and inventory needs administrator review",
      };
    }
    throw error;
  }

  const emailPreview = createAssignmentEmailPreview(assignedAsset, employee);
  res.status(200).json({
    success: true,
    data: { request: approvedRequest, asset: assignedAsset, emailPreview },
    message: "Request approved and asset issued. Review the notification before sending.",
  });
};
