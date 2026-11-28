import Shift from "../models/Shift";
import { readPagination } from "../utils/pagination";

export const listShifts = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await Shift.find(filter).skip(offset).limit(limit).lean();
  const total = await Shift.countDocuments(filter);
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

export const createShift = async (req, res) => {
  const { name, startTime, endTime, gracePeriodMinutes, breakMinutes } =
    req.body;
  if (!name || !startTime || !endTime) {
    throw {
      statusCode: 400,
      message: "Shift name, start time, and end time are required",
    };
  }
  const shiftData = {
    tenantId: req.user.tenantId,
    name,
    startTime,
    endTime,
    isActive: true,
    createdBy: req.user.userId,
    ...(gracePeriodMinutes !== undefined && { gracePeriodMinutes }),
    ...(breakMinutes !== undefined && { breakMinutes }),
  };
  const shift = await Shift.create(shiftData);
  res.status(201).json({ success: true, data: shift });
};

export const getShift = async (req, res) => {
  const shift = await Shift.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!shift) {
    throw { statusCode: 404, message: "Shift not found" };
  }
  res.status(200).json({ success: true, data: shift });
};

export const updateShift = async (req, res) => {
  const { name, startTime, endTime, gracePeriodMinutes, breakMinutes } =
    req.body;
  const updates = {
    ...(name && { name }),
    ...(startTime && { startTime }),
    ...(endTime && { endTime }),
    ...(gracePeriodMinutes !== undefined && { gracePeriodMinutes }),
    ...(breakMinutes !== undefined && { breakMinutes }),
    updatedBy: req.user.userId,
  };
  const shift = await Shift.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!shift) {
    throw { statusCode: 404, message: "Shift not found" };
  }
  res.status(200).json({ success: true, data: shift });
};

export const deleteShift = async (req, res) => {
  const shift = await Shift.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!shift) {
    throw { statusCode: 404, message: "Shift not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Shift deleted successfully" });
};
