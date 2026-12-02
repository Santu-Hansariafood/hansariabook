import mongoose from "mongoose";

const payslipSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    payrollRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PayrollRun",
      required: true,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    presentDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    leaveDays: { type: Number, default: 0 },
    lopDays: { type: Number, default: 0 },
    overtimeHours: { type: Number, default: 0 },
    grossSalary: { type: Number, required: true },
    totalDeductions: { type: Number, required: true },
    netSalary: { type: Number, required: true },
    earnings: {
      basic: { type: Number, default: 0 },
      hra: { type: Number, default: 0 },
      conveyance: { type: Number, default: 0 },
      specialAllowance: { type: Number, default: 0 },
    },
    deductions: {
      pf: { type: Number, default: 0 },
      esi: { type: Number, default: 0 },
      pt: { type: Number, default: 0 },
    },
    employerContributions: {
      pf: { type: Number, default: 0 },
    },
    isActive: { type: Boolean, required: true, default: true },
    emailStatus: {
      type: String,
      enum: ["PENDING", "SENDING", "SENT", "FAILED", "HELD_DOB"],
      default: "PENDING",
    },
    emailSentAt: { type: Date },
    emailDeliveryStartedAt: { type: Date },
    emailError: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

payslipSchema.index({ payrollRunId: 1, employeeId: 1 }, { unique: true });
payslipSchema.index({ tenantId: 1, payrollRunId: 1, emailStatus: 1 });
payslipSchema.index({ tenantId: 1, employeeId: 1, isActive: 1, createdAt: -1 });

export default mongoose.model("Payslip", payslipSchema);
