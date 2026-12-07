import mongoose from "mongoose";

const assetItemSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    assetName: { type: String, required: true, trim: true, maxlength: 120 },
    assetKey: { type: String, required: true, trim: true, maxlength: 120 },
    modelNumber: { type: String, required: true, trim: true, maxlength: 80 },
    companyName: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    imeiNumber: { type: String, required: true, trim: true, maxlength: 40 },
    assetTag: { type: String, required: true, trim: true, maxlength: 40 },
    status: {
      type: String,
      required: true,
      enum: ["AVAILABLE", "ASSIGNED", "RETIRED"],
      default: "AVAILABLE",
    },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    issuedAt: { type: Date },
    issuedBy: { type: mongoose.Schema.Types.ObjectId },
    emailSentAt: { type: Date },
    emailLastError: { type: String, maxlength: 1000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

assetItemSchema.index({ tenantId: 1, assetTag: 1 }, { unique: true });
assetItemSchema.index(
  { tenantId: 1, imeiNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { imeiNumber: { $type: "string" } },
    name: "tenant_asset_imei_unique",
  },
);
assetItemSchema.index({ tenantId: 1, status: 1, assetKey: 1 });
assetItemSchema.index({ tenantId: 1, employeeId: 1, status: 1 });

export default mongoose.model("AssetItem", assetItemSchema);
