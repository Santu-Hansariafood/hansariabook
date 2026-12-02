import mongoose from "mongoose";

const leaveTypeSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 20,
      match: /^[A-Z0-9_-]+$/,
    },
    defaultDaysPerYear: { type: Number, required: true, min: 0, max: 365 },
    carryForwardEnabled: { type: Boolean, required: true, default: false },
    maxCarryForwardDays: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 365,
    },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

leaveTypeSchema.index({ tenantId: 1 });

export default mongoose.model("LeaveType", leaveTypeSchema);
