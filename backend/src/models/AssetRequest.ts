import mongoose from "mongoose";

const assetRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    requestType: {
      type: String,
      required: true,
      enum: ["NEW", "REPLACEMENT"],
    },
    assetName: { type: String, required: true, trim: true, maxlength: 120 },
    assetKey: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 80 },
    existingAssetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AssetItem",
    },
    reason: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      required: true,
      enum: ["PENDING", "PROCESSING", "APPROVED", "REJECTED"],
      default: "PENDING",
    },
    assignedAssetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AssetItem",
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId },
    reviewedAt: { type: Date },
    reviewNote: { type: String, trim: true, maxlength: 1000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

assetRequestSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
assetRequestSchema.index({ tenantId: 1, employeeId: 1, createdAt: -1 });

export default mongoose.model("AssetRequest", assetRequestSchema);
