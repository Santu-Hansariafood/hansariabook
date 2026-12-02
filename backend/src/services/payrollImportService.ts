import Employee from "../models/Employee";
import PayrollImportBatch from "../models/PayrollImportBatch";
import PayrollRun from "../models/PayrollRun";
import Payslip from "../models/Payslip";
import { issueApprovedPayslips } from "./payslipDeliveryService";

const maximumImportRows = 500;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const readAmount = (
  value: unknown,
  rowNumber: number,
  field: string,
  errors: string[],
) => {
  const amount =
    value === "" || value === null || value === undefined ? 0 : Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    errors.push(`Row ${rowNumber}: ${field} must be a non-negative number.`);
    return 0;
  }
  return amount;
};

const populateBatchEmployees = (query) =>
  query.populate("rows.employeeId", "name employeeCode email");

export const createPayrollImportBatch = async (
  tenantId,
  submittedBy,
  monthValue,
  yearValue,
  fileNameValue,
  inputRows,
) => {
  const month = Number(monthValue);
  const year = Number(yearValue);
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw {
      statusCode: 400,
      message: "Payroll month must be between 1 and 12",
    };
  }
  if (!Number.isInteger(year) || year < 2000 || year > currentYear + 1) {
    throw {
      statusCode: 400,
      message: `Payroll year must be between 2000 and ${currentYear + 1}`,
    };
  }
  if (
    !Array.isArray(inputRows) ||
    inputRows.length === 0 ||
    inputRows.length > maximumImportRows
  ) {
    throw {
      statusCode: 400,
      message: `Upload between 1 and ${maximumImportRows} employee rows`,
    };
  }
  if (await PayrollRun.exists({ tenantId, month, year, isActive: true })) {
    throw {
      statusCode: 409,
      message: "A payroll run already exists for this month and year",
    };
  }

  const errors: string[] = [];
  const rowNumbers = new Set<number>();
  const employeeCodes = new Set<string>();
  const normalizedRows = inputRows.map((input, index) => {
    const rowNumber =
      Number.isInteger(Number(input?.rowNumber)) && Number(input.rowNumber) >= 2
        ? Number(input.rowNumber)
        : index + 2;
    const employeeCode = String(input?.employeeCode ?? "")
      .trim()
      .toUpperCase();
    if (!employeeCode)
      errors.push(`Row ${rowNumber}: employee code is required.`);
    if (rowNumbers.has(rowNumber))
      errors.push(`Row ${rowNumber}: duplicate spreadsheet row number.`);
    rowNumbers.add(rowNumber);
    if (employeeCode && employeeCodes.has(employeeCode))
      errors.push(
        `Row ${rowNumber}: employee code ${employeeCode} is duplicated.`,
      );
    if (employeeCode) employeeCodes.add(employeeCode);

    const earnings = {
      basic: readAmount(input?.basicSalary, rowNumber, "Basic", errors),
      hra: readAmount(input?.hra, rowNumber, "HRA", errors),
      conveyance: readAmount(
        input?.conveyance,
        rowNumber,
        "Conveyance",
        errors,
      ),
      specialAllowance: readAmount(
        input?.specialAllowance,
        rowNumber,
        "Special allowance",
        errors,
      ),
    };
    const deductions = {
      pf: readAmount(input?.pfDeduction, rowNumber, "PF", errors),
      esi: readAmount(input?.esiDeduction, rowNumber, "ESI", errors),
      pt: readAmount(input?.ptDeduction, rowNumber, "Professional tax", errors),
    };
    const employerContributions = {
      pf: readAmount(
        input?.employerPfContribution,
        rowNumber,
        "Employer PF contribution",
        errors,
      ),
    };
    const daysInMonth = new Date(year, month, 0).getDate();
    const presentDays = readAmount(
      input?.presentDays,
      rowNumber,
      "Present days",
      errors,
    );
    const absentDays = readAmount(
      input?.absentDays,
      rowNumber,
      "Absent days",
      errors,
    );
    const leaveDays = readAmount(
      input?.leaveDays,
      rowNumber,
      "Leave days",
      errors,
    );
    const lopDays = readAmount(input?.lopDays, rowNumber, "LOP days", errors);
    const overtimeHours = readAmount(
      input?.overtimeHours,
      rowNumber,
      "Overtime hours",
      errors,
    );
    for (const [label, value] of Object.entries({
      presentDays,
      absentDays,
      leaveDays,
      lopDays,
    })) {
      if (value > daysInMonth)
        errors.push(
          `Row ${rowNumber}: ${label} cannot exceed ${daysInMonth} days.`,
        );
    }
    if (presentDays + absentDays + leaveDays > daysInMonth) {
      errors.push(
        `Row ${rowNumber}: present, absent, and leave days cannot total more than ${daysInMonth}.`,
      );
    }
    if (lopDays > absentDays + leaveDays) {
      errors.push(
        `Row ${rowNumber}: LOP days cannot exceed absent plus leave days.`,
      );
    }

    const grossSalary = roundMoney(
      Object.values(earnings).reduce((sum, amount) => sum + amount, 0),
    );
    const totalDeductions = roundMoney(
      Object.values(deductions).reduce((sum, amount) => sum + amount, 0),
    );
    if (totalDeductions > grossSalary) {
      errors.push(
        `Row ${rowNumber}: total deductions cannot exceed gross pay.`,
      );
    }
    return {
      rowNumber,
      employeeCode,
      presentDays,
      absentDays,
      leaveDays,
      lopDays,
      overtimeHours,
      earnings: Object.fromEntries(
        Object.entries(earnings).map(([key, amount]) => [
          key,
          roundMoney(amount),
        ]),
      ),
      deductions: Object.fromEntries(
        Object.entries(deductions).map(([key, amount]) => [
          key,
          roundMoney(amount),
        ]),
      ),
      employerContributions: Object.fromEntries(
        Object.entries(employerContributions).map(([key, amount]) => [
          key,
          roundMoney(amount),
        ]),
      ),
      grossSalary,
      totalDeductions,
      netSalary: roundMoney(Math.max(0, grossSalary - totalDeductions)),
    };
  });
  if (errors.length > 0) {
    throw { statusCode: 400, message: errors.slice(0, 25).join(" ") };
  }

  const employees = await Employee.find({
    tenantId,
    isActive: true,
    employeeCode: { $in: Array.from(employeeCodes) },
  })
    .select("_id employeeCode")
    .lean();
  const employeesByCode = new Map(
    employees.map((employee) => [
      employee.employeeCode.toUpperCase(),
      employee,
    ]),
  );
  const missingCodes = normalizedRows
    .filter((row) => !employeesByCode.has(row.employeeCode))
    .map(
      (row) =>
        `Row ${row.rowNumber}: active employee ${row.employeeCode} was not found in this company.`,
    );
  if (missingCodes.length > 0) {
    throw { statusCode: 400, message: missingCodes.slice(0, 25).join(" ") };
  }

  const rows = normalizedRows.map((row) => ({
    ...row,
    employeeId: employeesByCode.get(row.employeeCode)._id,
  }));
  const totalGross = roundMoney(
    rows.reduce((sum, row) => sum + row.grossSalary, 0),
  );
  const totalDeductions = roundMoney(
    rows.reduce((sum, row) => sum + row.totalDeductions, 0),
  );
  const totalNet = roundMoney(
    rows.reduce((sum, row) => sum + row.netSalary, 0),
  );
  const sourceFileName = String(fileNameValue || "payroll-register.xlsx")
    .replace(/[^\w.-]/g, "_")
    .slice(0, 120);

  let batch;
  try {
    batch = await PayrollImportBatch.create({
      tenantId,
      month,
      year,
      sourceFileName,
      status: "PENDING_APPROVAL",
      isPeriodActive: true,
      employeeCount: rows.length,
      totalGross,
      totalDeductions,
      totalNet,
      rows,
      submittedBy,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw {
        statusCode: 409,
        message:
          "A payroll import for this month and year is already pending review",
      };
    }
    throw error;
  }
  return populateBatchEmployees(PayrollImportBatch.findById(batch._id));
};

export const listPayrollImportBatches = async (
  tenantId,
  page = 1,
  limit = 20,
) => {
  const filter = { tenantId };
  const items = await PayrollImportBatch.find(filter)
    .select(
      "month year sourceFileName status isPeriodActive employeeCount totalGross totalDeductions totalNet createdAt updatedAt approvedAt payrollRunId",
    )
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  const total = await PayrollImportBatch.countDocuments(filter);
  return {
    items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getPayrollImportBatch = async (tenantId, id) => {
  const batch = await populateBatchEmployees(
    PayrollImportBatch.findOne({ _id: id, tenantId }),
  );
  if (!batch)
    throw { statusCode: 404, message: "Payroll import was not found" };
  return batch;
};

export const rejectPayrollImportBatch = async (tenantId, id, rejectedBy) => {
  const batch = await PayrollImportBatch.findOneAndUpdate(
    { _id: id, tenantId, status: "PENDING_APPROVAL" },
    {
      $set: {
        status: "REJECTED",
        isPeriodActive: false,
        rejectedBy,
        rejectedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!batch)
    throw {
      statusCode: 409,
      message: "Only a pending payroll import can be rejected",
    };
  return batch;
};

export const approvePayrollImportBatch = async (tenantId, id, approvedBy) => {
  let batch = await PayrollImportBatch.findOne({ _id: id, tenantId });
  if (!batch)
    throw { statusCode: 404, message: "Payroll import was not found" };
  if (batch.status === "REJECTED")
    throw {
      statusCode: 409,
      message: "A rejected payroll import cannot be approved",
    };
  if (batch.status === "PENDING_APPROVAL") {
    const claim = await PayrollImportBatch.updateOne(
      { _id: id, tenantId, status: "PENDING_APPROVAL" },
      { $set: { status: "APPROVING", approvedBy } },
    );
    if (claim.modifiedCount !== 1)
      throw {
        statusCode: 409,
        message: "This payroll import is already being processed",
      };
    batch.status = "APPROVING";
    batch.approvedBy = approvedBy;
  } else if (batch.status === "APPROVING") {
    if (batch.approvedBy?.toString() !== approvedBy.toString()) {
      throw {
        statusCode: 409,
        message: "Another administrator is processing this payroll import",
      };
    }
    if (Date.now() - new Date(batch.updatedAt).getTime() < 5 * 60 * 1000) {
      throw {
        statusCode: 409,
        message:
          "Payroll approval is already in progress; try again in a few minutes if it does not finish",
      };
    }
  }

  let run = await PayrollRun.findOne({
    tenantId,
    importBatchId: batch._id.toString(),
  });
  if (!run) {
    const existingRun = await PayrollRun.findOne({
      tenantId,
      month: batch.month,
      year: batch.year,
      isActive: true,
    });
    if (existingRun) {
      await PayrollImportBatch.updateOne(
        {
          _id: batch._id,
          status: "APPROVING",
          payrollRunId: { $exists: false },
        },
        { $set: { status: "PENDING_APPROVAL" }, $unset: { approvedBy: 1 } },
      );
      throw {
        statusCode: 409,
        message: "A payroll run already exists for this month and year",
      };
    }
    run = await PayrollRun.create({
      tenantId,
      month: batch.month,
      year: batch.year,
      source: "EXCEL_IMPORT",
      importBatchId: batch._id,
      status: "PROCESSING",
      isActive: true,
      employeeCount: batch.employeeCount,
      totalGross: batch.totalGross,
      totalDeductions: batch.totalDeductions,
      totalNet: batch.totalNet,
      createdBy: batch.submittedBy,
    });
  }

  if (
    run.status !== "APPROVED" &&
    run.status !== "LOCKED" &&
    run.status !== "PAID"
  ) {
    await Payslip.bulkWrite(
      batch.rows.map((row) => ({
        updateOne: {
          filter: {
            tenantId,
            payrollRunId: run._id,
            employeeId: row.employeeId,
          },
          update: {
            $setOnInsert: {
              tenantId,
              payrollRunId: run._id,
              employeeId: row.employeeId,
              presentDays: row.presentDays,
              absentDays: row.absentDays,
              leaveDays: row.leaveDays,
              lopDays: row.lopDays,
              overtimeHours: row.overtimeHours,
              grossSalary: row.grossSalary,
              totalDeductions: row.totalDeductions,
              netSalary: row.netSalary,
              earnings: row.earnings,
              deductions: row.deductions,
              employerContributions: row.employerContributions,
              isActive: false,
              emailStatus: "PENDING",
              createdBy: batch.submittedBy,
            },
          },
          upsert: true,
        },
      })),
      { ordered: true },
    );
    run.status = "APPROVED";
    await run.save();
  }

  batch.status = "APPROVED";
  batch.isPeriodActive = false;
  batch.payrollRunId = run._id;
  batch.approvedBy = approvedBy;
  batch.approvedAt = batch.approvedAt || new Date();
  await batch.save();

  const delivery = await issueApprovedPayslips(tenantId, run._id);
  return { batch, run, delivery };
};
