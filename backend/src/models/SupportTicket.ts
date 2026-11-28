import mongoose from "mongoose";

const supportTicketSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    issueType: {
      type: String,
      required: true,
      enum: ["COMPUTER_SYSTEM", "PRINTER"],
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "AssetItem" },
    status: {
      type: String,
      required: true,
      enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
      default: "OPEN",
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

supportTicketSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
supportTicketSchema.index({ tenantId: 1, employeeId: 1, createdAt: -1 });

export default mongoose.model("SupportTicket", supportTicketSchema);
