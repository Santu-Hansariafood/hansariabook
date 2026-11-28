import mongoose from "mongoose";

const leaveRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    leaveTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LeaveType",
      required: true,
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    totalDays: { type: Number, required: true, min: 1 },
    reason: { type: String, maxlength: 2000 },
    attachmentUrl: { type: String, maxlength: 2048 },
    status: {
      type: String,
      required: true,
      enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      default: "PENDING",
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId },
    actionedAt: { type: Date },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

leaveRequestSchema.index({ tenantId: 1, createdAt: -1 });
leaveRequestSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
leaveRequestSchema.index({ tenantId: 1, employeeId: 1, createdAt: -1 });

export default mongoose.model("LeaveRequest", leaveRequestSchema);
