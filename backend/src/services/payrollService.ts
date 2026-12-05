import Employee from "../models/Employee";
import AttendanceRecord from "../models/AttendanceRecord";
import LeaveRequest from "../models/LeaveRequest";
import SalaryStructure from "../models/SalaryStructure";
import PayrollRun from "../models/PayrollRun";
import Payslip from "../models/Payslip";

const roundMoney = (value: number) => Math.round((value || 0) * 100) / 100;

export const calculatePaidAttendanceDays = (
  presentDays: number,
  leaveDays: number,
  halfDayCount: number,
) =>
  presentDays +
  leaveDays +
  Math.min(halfDayCount, 2) +
  Math.max(0, halfDayCount - 2) * 0.5;

export const calculatePayrollAmounts = (
  salaryStructure,
  paidDays: number,
  totalDays: number,
) => {
  const grossSalary = roundMoney(
    (salaryStructure.grossSalary / totalDays) * paidDays,
  );
  const ratio =
    salaryStructure.grossSalary > 0
      ? grossSalary / salaryStructure.grossSalary
      : 0;
  const earnings = {
    basic: roundMoney((salaryStructure.basicSalary || 0) * ratio),
    hra: roundMoney((salaryStructure.hra || 0) * ratio),
    conveyance: roundMoney((salaryStructure.conveyance || 0) * ratio),
    specialAllowance: roundMoney(
      (salaryStructure.specialAllowance || 0) * ratio,
    ),
  };
  const deductions = {
    pf: roundMoney(salaryStructure.pfDeduction || 0),
    esi: roundMoney(salaryStructure.esiDeduction || 0),
    pt: roundMoney(salaryStructure.ptDeduction || 0),
  };
  const totalDeductions = roundMoney(
    deductions.pf + deductions.esi + deductions.pt,
  );
  const employerContributions = {
    pf: roundMoney((salaryStructure.employerPfContribution || 0) * ratio),
  };
  return {
    grossSalary,
    earnings,
    deductions,
    totalDeductions,
    employerContributions,
    netSalary: roundMoney(grossSalary - totalDeductions),
  };
};

export const calculatePayroll = async (
  tenantId,
  month,
  year,
  branchId,
  createdBy,
) => {
  const existing = await PayrollRun.findOne({
    tenantId,
    month,
    year,
    ...(branchId && { branchId }),
  });
  if (existing) {
    throw {
      statusCode: 409,
      message: "Payroll already exists for this period",
    };
  }

  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);
  const totalDaysInMonth = endDate.getDate();

  const employeeFilter = {
    tenantId,
    isActive: true,
    ...(branchId && { branchId }),
  };
  const employees = await Employee.find(employeeFilter).lean();

  const payrollRunData = {
    tenantId,
    month,
    year,
    status: "PROCESSING" as const,
    isActive: true,
    ...(branchId && { branchId }),
    ...(createdBy && { createdBy }),
  };
  const payrollRun = await PayrollRun.create(payrollRunData);
  if (!payrollRun) {
    throw { statusCode: 500, message: "Unable to create the payroll run" };
  }

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;

  for (const employee of employees) {
    const attendanceRecords = await AttendanceRecord.find({
      tenantId,
      employeeId: employee._id,
      date: { $gte: startDate, $lte: endDate },
    }).lean();

    const presentDays = attendanceRecords.filter(
      (r) => r.status === "PRESENT" || r.status === "LATE",
    ).length;
    const absentDays = attendanceRecords.filter(
      (r) => r.status === "ABSENT",
    ).length;
    const halfDayCount = attendanceRecords.filter(
      (r) => r.status === "HALF_DAY",
    ).length;
    const overtimeMinutes = attendanceRecords.reduce(
      (sum, r) => sum + (r.overtimeMinutes || 0),
      0,
    );
    const overtimeHours = Math.round((overtimeMinutes / 60) * 100) / 100;

    const leaveRequests = await LeaveRequest.find({
      tenantId,
      employeeId: employee._id,
      status: "APPROVED",
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    }).lean();
    const leaveDays = leaveRequests.reduce((sum, l) => sum + l.totalDays, 0);

    const paidDays = calculatePaidAttendanceDays(
      presentDays,
      leaveDays,
      halfDayCount,
    );
    const lopDays = Math.max(0, totalDaysInMonth - paidDays);

    const salaryStructure = await SalaryStructure.findOne({
      employeeId: employee._id,
      isActive: true,
    }).lean();
    if (!salaryStructure) {
      continue;
    }

    const amounts = calculatePayrollAmounts(
      salaryStructure,
      paidDays,
      totalDaysInMonth,
    );

    const payslipFilter = {
      payrollRunId: payrollRun._id,
      employeeId: employee._id,
    };
    const payslipData = {
      tenantId,
      payrollRunId: payrollRun._id,
      employeeId: employee._id,
      presentDays,
      absentDays,
      leaveDays,
      lopDays,
      overtimeHours,
      ...amounts,
      isActive: false,
      emailStatus: "PENDING",
      ...(createdBy && { createdBy }),
    };
    await Payslip.findOneAndUpdate(
      payslipFilter,
      { $set: payslipData },
      { upsert: true, new: true },
    );

    totalGross += amounts.grossSalary;
    totalDeductions += amounts.totalDeductions;
    totalNet += amounts.netSalary;
  }

  payrollRun.totalGross = Math.round(totalGross * 100) / 100;
  payrollRun.totalDeductions = Math.round(totalDeductions * 100) / 100;
  payrollRun.totalNet = Math.round(totalNet * 100) / 100;
  payrollRun.employeeCount = employees.length;
  payrollRun.status = "PROCESSING";
  await payrollRun.save();

  return payrollRun;
};

export const approvePayrollRun = async (tenantId, id) => {
  const run = await PayrollRun.findOne({ _id: id, tenantId });
  if (!run) {
    throw { statusCode: 404, message: "Payroll run not found" };
  }
  if (run.status !== "DRAFT" && run.status !== "PROCESSING") {
    throw {
      statusCode: 409,
      message: "Payroll run cannot be approved from its current status",
    };
  }
  run.status = "APPROVED";
  await run.save();
  return run;
};

export const lockPayrollRun = async (tenantId, id) => {
  const run = await PayrollRun.findOne({ _id: id, tenantId });
  if (!run) {
    throw { statusCode: 404, message: "Payroll run not found" };
  }
  if (run.status !== "APPROVED") {
    throw {
      statusCode: 409,
      message: "Only an approved payroll run can be locked",
    };
  }
  run.status = "LOCKED";
  await run.save();
  return run;
};
