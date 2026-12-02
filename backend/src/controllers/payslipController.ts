import Payslip from "../models/Payslip";
import { readPagination } from "../utils/pagination";
import PayrollRun from "../models/PayrollRun";
import Employee from "../models/Employee";
import LeaveBalance from "../models/LeaveBalance";
import { getOrCreatePayslipTemplate } from "../services/payslipTemplateService";
import { buildPayslipPdf } from "../services/payslipPdfService";
import { getPayslipPassword } from "../services/payslipSecurityService";
import { employeeAssignmentFilter } from "../utils/hrEmployeeAccess";

const parseOptionalPeriodNumber = (value, label, minimum, maximum) => {
  if (value === undefined || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw {
      statusCode: 400,
      message: `${label} must be an integer between ${minimum} and ${maximum}`,
    };
  }
  return parsed;
};

const getPayslipFilter = async (req, month?: number, year?: number) => {
  const filter: {
    tenantId: typeof req.user.tenantId;
    employeeId?: typeof req.user.employeeId;
    isActive: boolean;
    payrollRunId?: { $in: string[] };
  } = {
    tenantId: req.user.tenantId,
    isActive: true,
  };
  if (req.user.role === "employee") {
    if (!req.user.employeeId) {
      throw {
        statusCode: 403,
        message: "Your account is not linked to an employee profile",
      };
    }
    filter.employeeId = req.user.employeeId;
    const employeeHasDateOfBirth = await Employee.exists({
      _id: req.user.employeeId,
      tenantId: req.user.tenantId,
      dateOfBirth: { $type: "date" },
    });
    if (!employeeHasDateOfBirth) {
      filter.payrollRunId = { $in: [] };
      return filter;
    }
  }
  if (req.user.role === "hr") {
    Object.assign(filter, employeeAssignmentFilter(req.user));
  }
  const approvedRuns = await PayrollRun.find({
    tenantId: req.user.tenantId,
    isActive: true,
    status: { $in: ["APPROVED", "LOCKED", "PAID"] },
    ...(month && { month }),
    ...(year && { year }),
  }).distinct("_id");
  filter.payrollRunId = { $in: approvedRuns.map((id) => id.toString()) };
  return filter;
};

const populatePayslipRefs = (query) =>
  query.populate("payrollRunId", "month year").populate({
    path: "employeeId",
    select: "name employeeCode email dateOfBirth pfUan esicNumber",
    populate: [
      { path: "departmentId", select: "name" },
      { path: "designationId", select: "title" },
    ],
  });

const getPayslipLeaveBalances = async (tenantId, payslip) => {
  const employee = payslip.employeeId;
  const payrollRun = payslip.payrollRunId;
  if (
    !employee ||
    typeof employee === "string" ||
    !payrollRun ||
    typeof payrollRun === "string"
  )
    return [];
  return LeaveBalance.find({
    tenantId,
    employeeId: employee._id,
    year: payrollRun.year,
    isActive: true,
  })
    .populate("leaveTypeId", "name")
    .sort({ leaveTypeId: 1 })
    .lean();
};

export const listPayslips = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const currentYear = new Date().getFullYear();
  const month = parseOptionalPeriodNumber(req.query.month, "month", 1, 12);
  const year = parseOptionalPeriodNumber(
    req.query.year,
    "year",
    2000,
    currentYear + 1,
  );
  const filter = await getPayslipFilter(req, month, year);
  const items = await populatePayslipRefs(
    Payslip.find(filter).sort({ createdAt: -1 }),
  )
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await Payslip.countDocuments(filter);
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

export const getPayslip = async (req, res) => {
  const filter = await getPayslipFilter(req);
  const payslip = await populatePayslipRefs(
    Payslip.findOne({ _id: req.params.id, ...filter }),
  );
  if (!payslip) {
    throw { statusCode: 404, message: "Payslip not found" };
  }
  const leaveBalances = await getPayslipLeaveBalances(
    req.user.tenantId,
    payslip,
  );
  res
    .status(200)
    .json({ success: true, data: { ...payslip.toObject(), leaveBalances } });
};

export const getPayslipPdf = async (req, res) => {
  const filter = await getPayslipFilter(req);
  const payslip = await populatePayslipRefs(
    Payslip.findOne({ _id: req.params.id, ...filter }),
  );
  if (!payslip) {
    throw { statusCode: 404, message: "Payslip not found" };
  }
  const employee = payslip.employeeId;
  if (!employee || typeof employee === "string") {
    throw {
      statusCode: 409,
      message:
        "Employee profile is not available for password-protected payslip generation",
    };
  }
  const template = await getOrCreatePayslipTemplate(req.user.tenantId);
  const leaveBalances = await getPayslipLeaveBalances(
    req.user.tenantId,
    payslip,
  );
  const { buffer, filename } = await buildPayslipPdf({
    payslip: { ...payslip.toObject(), leaveBalances },
    template,
    userPassword: getPayslipPassword(employee.dateOfBirth),
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.status(200).send(buffer);
};
