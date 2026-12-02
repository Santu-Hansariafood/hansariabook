import mongoose from "mongoose";

const salaryStructureSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    salaryType: {
      type: String,
      required: true,
      enum: ["MONTHLY", "DAILY", "HOURLY", "PIECE_RATE"],
    },
    basicSalary: { type: Number, required: true, min: 0 },
    hra: { type: Number, min: 0, default: 0 },
    conveyance: { type: Number, min: 0, default: 0 },
    specialAllowance: { type: Number, min: 0, default: 0 },
    pfDeduction: { type: Number, min: 0, default: 0 },
    employerPfContribution: { type: Number, min: 0, default: 0 },
    esiDeduction: { type: Number, min: 0, default: 0 },
    ptDeduction: { type: Number, min: 0, default: 0 },
    grossSalary: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

salaryStructureSchema.index({ employeeId: 1 });
salaryStructureSchema.index({ tenantId: 1, isActive: 1, employeeId: 1 });

export default mongoose.model("SalaryStructure", salaryStructureSchema);
