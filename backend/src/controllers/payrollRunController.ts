import PayrollRun from "../models/PayrollRun";
import * as payrollService from "../services/payrollService";
import { issueApprovedPayslips } from "../services/payslipDeliveryService";
import { readPagination } from "../utils/pagination";

export const listPayrollRuns = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const filter = { tenantId: req.user.tenantId };
  const items = await PayrollRun.find(filter)
    .sort({ year: -1, month: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await PayrollRun.countDocuments(filter);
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

export const getPayrollRun = async (req, res) => {
  const run = await PayrollRun.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!run) {
    throw { statusCode: 404, message: "Payroll run not found" };
  }
  res.status(200).json({ success: true, data: run });
};

export const deletePayrollRun = async (req, res) => {
  const existingRun = await PayrollRun.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!existingRun) {
    throw { statusCode: 404, message: "Payroll run not found" };
  }
  if (["APPROVED", "LOCKED", "PAID"].includes(existingRun.status)) {
    throw {
      statusCode: 409,
      message: "Approved or finalized payroll runs cannot be deleted",
    };
  }
  const run = await PayrollRun.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      status: { $in: ["DRAFT", "PROCESSING"] },
    },
    { $set: { isActive: false } },
    { new: true, runValidators: true },
  );
  if (!run) {
    throw { statusCode: 404, message: "Payroll run not found" };
  }
  res
    .status(200)
    .json({ success: true, message: "Payroll run deleted successfully" });
};

export const calculatePayrollRun = async (req, res) => {
  const { month, year, branchId } = req.body;
  if (!month || !year) {
    throw { statusCode: 400, message: "month and year are required" };
  }
  const run = await payrollService.calculatePayroll(
    req.user.tenantId,
    month,
    year,
    branchId,
    req.user.userId,
  );
  res.status(201).json({ success: true, data: run });
};

export const approvePayrollRun = async (req, res) => {
  const run = await payrollService.approvePayrollRun(
    req.user.tenantId,
    req.params.id,
  );
  const delivery = await issueApprovedPayslips(req.user.tenantId, run._id);
  res
    .status(200)
    .json({ success: true, data: { ...run.toObject(), delivery } });
};

export const lockPayrollRun = async (req, res) => {
  const run = await payrollService.lockPayrollRun(
    req.user.tenantId,
    req.params.id,
  );
  res.status(200).json({ success: true, data: run });
};
