import mongoose from "mongoose";

const payrollRunSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    source: {
      type: String,
      enum: ["ATTENDANCE", "EXCEL_IMPORT"],
      default: "ATTENDANCE",
    },
    importBatchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PayrollImportBatch",
    },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    totalGross: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    totalNet: { type: Number, default: 0 },
    employeeCount: { type: Number, default: 0 },
    status: {
      type: String,
      required: true,
      enum: ["DRAFT", "PROCESSING", "APPROVED", "LOCKED", "PAID"],
      default: "DRAFT",
    },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

payrollRunSchema.index({ tenantId: 1, year: -1, month: -1 });
payrollRunSchema.index({ importBatchId: 1 }, { unique: true, sparse: true });

export default mongoose.model("PayrollRun", payrollRunSchema);
