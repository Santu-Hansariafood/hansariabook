import SalaryStructure from "../models/SalaryStructure";
import Employee from "../models/Employee";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";

const readAmount = (value, label, fallback = 0) => {
  const amount =
    value === undefined
      ? fallback
      : typeof value === "string" && value.trim()
        ? Number(value)
        : value;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
    throw {
      statusCode: 400,
      message: `${label} must be a non-negative number`,
    };
  }
  return amount;
};

export const listSalaryStructures = async (req, res) => {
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
      isActive: true,
    }),
    ...employeeAssignmentFilter(req.user),
  };
  if (
    typeof req.query.employeeId === "string" &&
    req.user.role !== "employee"
  ) {
    assertEmployeeAccess(req.user, req.query.employeeId);
    filter.employeeId = req.query.employeeId;
  }
  const items = await SalaryStructure.find(filter)
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await SalaryStructure.countDocuments(filter);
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

export const createSalaryStructure = async (req, res) => {
  const {
    employeeId,
    salaryType,
    basicSalary,
    hra,
    conveyance,
    specialAllowance,
    pfDeduction,
    employerPfContribution,
    esiDeduction,
    ptDeduction,
  } = req.body;
  if (!employeeId || !salaryType || basicSalary === undefined) {
    throw {
      statusCode: 400,
      message: "employeeId, salaryType, and basicSalary are required",
    };
  }
  assertEmployeeAccess(req.user, employeeId);
  if (
    !(await Employee.exists({
      _id: employeeId,
      tenantId: req.user.tenantId,
      isActive: true,
    }))
  ) {
    throw {
      statusCode: 400,
      message: "Select an active employee in your workspace",
    };
  }
  const amounts = {
    basicSalary: readAmount(basicSalary, "Basic salary"),
    hra: readAmount(hra, "HRA"),
    conveyance: readAmount(conveyance, "Conveyance"),
    specialAllowance: readAmount(specialAllowance, "Special allowance"),
    pfDeduction: readAmount(pfDeduction, "Employee PF contribution"),
    employerPfContribution: readAmount(
      employerPfContribution,
      "Employer PF contribution",
    ),
    esiDeduction: readAmount(esiDeduction, "ESI deduction"),
    ptDeduction: readAmount(ptDeduction, "Professional tax"),
  };
  if (amounts.basicSalary === 0) {
    throw {
      statusCode: 400,
      message: "Basic salary must be greater than zero",
    };
  }
  const grossSalary =
    amounts.basicSalary +
    amounts.hra +
    amounts.conveyance +
    amounts.specialAllowance;
  if (
    amounts.pfDeduction + amounts.esiDeduction + amounts.ptDeduction >
    grossSalary
  ) {
    throw {
      statusCode: 400,
      message: "Total deductions cannot exceed gross salary",
    };
  }
  const salaryStructureData = {
    tenantId: req.user.tenantId,
    employeeId,
    salaryType,
    ...amounts,
    grossSalary,
    isActive: true,
    createdBy: req.user.userId,
  };
  const salaryStructure = await SalaryStructure.create(salaryStructureData);
  res.status(201).json({ success: true, data: salaryStructure });
};

export const getSalaryStructure = async (req, res) => {
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const salaryStructure = await SalaryStructure.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
  });
  if (!salaryStructure) {
    throw { statusCode: 404, message: "Salary structure not found" };
  }
  res.status(200).json({ success: true, data: salaryStructure });
};

export const updateSalaryStructure = async (req, res) => {
  const {
    salaryType,
    basicSalary,
    hra,
    conveyance,
    specialAllowance,
    pfDeduction,
    employerPfContribution,
    esiDeduction,
    ptDeduction,
  } = req.body;
  const existing = await SalaryStructure.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user),
  });
  if (!existing) {
    throw { statusCode: 404, message: "Salary structure not found" };
  }
  const amounts = {
    basicSalary: readAmount(basicSalary, "Basic salary", existing.basicSalary),
    hra: readAmount(hra, "HRA", existing.hra),
    conveyance: readAmount(conveyance, "Conveyance", existing.conveyance),
    specialAllowance: readAmount(
      specialAllowance,
      "Special allowance",
      existing.specialAllowance,
    ),
    pfDeduction: readAmount(
      pfDeduction,
      "Employee PF contribution",
      existing.pfDeduction,
    ),
    employerPfContribution: readAmount(
      employerPfContribution,
      "Employer PF contribution",
      existing.employerPfContribution ?? 0,
    ),
    esiDeduction: readAmount(
      esiDeduction,
      "ESI deduction",
      existing.esiDeduction,
    ),
    ptDeduction: readAmount(
      ptDeduction,
      "Professional tax",
      existing.ptDeduction,
    ),
  };
  if (amounts.basicSalary === 0) {
    throw {
      statusCode: 400,
      message: "Basic salary must be greater than zero",
    };
  }
  const grossSalary =
    amounts.basicSalary +
    amounts.hra +
    amounts.conveyance +
    amounts.specialAllowance;
  if (
    amounts.pfDeduction + amounts.esiDeduction + amounts.ptDeduction >
    grossSalary
  ) {
    throw {
      statusCode: 400,
      message: "Total deductions cannot exceed gross salary",
    };
  }

  const updates = {
    grossSalary,
    ...(salaryType && { salaryType }),
    ...amounts,
    updatedBy: req.user.userId,
  };
  const salaryStructure = await SalaryStructure.findOneAndUpdate(
    {
      _id: req.params.id,
      tenantId: req.user.tenantId,
      ...employeeAssignmentFilter(req.user),
    },
    { $set: updates },
    { new: true, runValidators: true },
  );
  res.status(200).json({ success: true, data: salaryStructure });
};
