import mongoose from "mongoose";

const payrollImportRowSchema = new mongoose.Schema(
  {
    rowNumber: { type: Number, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    employeeCode: { type: String, required: true },
    presentDays: { type: Number, required: true },
    absentDays: { type: Number, required: true },
    leaveDays: { type: Number, required: true },
    lopDays: { type: Number, required: true },
    overtimeHours: { type: Number, required: true },
    earnings: {
      basic: { type: Number, required: true },
      hra: { type: Number, required: true },
      conveyance: { type: Number, required: true },
      specialAllowance: { type: Number, required: true },
    },
    deductions: {
      pf: { type: Number, required: true },
      esi: { type: Number, required: true },
      pt: { type: Number, required: true },
    },
    employerContributions: {
      pf: { type: Number, default: 0 },
    },
    grossSalary: { type: Number, required: true },
    totalDeductions: { type: Number, required: true },
    netSalary: { type: Number, required: true },
  },
  { _id: false },
);

const payrollImportBatchSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    sourceFileName: { type: String, required: true },
    status: {
      type: String,
      enum: ["PENDING_APPROVAL", "APPROVING", "APPROVED", "REJECTED"],
      required: true,
      default: "PENDING_APPROVAL",
    },
    isPeriodActive: { type: Boolean, required: true, default: true },
    employeeCount: { type: Number, required: true },
    totalGross: { type: Number, required: true },
    totalDeductions: { type: Number, required: true },
    totalNet: { type: Number, required: true },
    rows: { type: [payrollImportRowSchema], required: true },
    payrollRunId: { type: mongoose.Schema.Types.ObjectId, ref: "PayrollRun" },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId },
    approvedAt: { type: Date },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId },
    rejectedAt: { type: Date },
  },
  { timestamps: true },
);

payrollImportBatchSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
payrollImportBatchSchema.index(
  { tenantId: 1, month: 1, year: 1, isPeriodActive: 1 },
  { unique: true, partialFilterExpression: { isPeriodActive: true } },
);

export default mongoose.model("PayrollImportBatch", payrollImportBatchSchema);
