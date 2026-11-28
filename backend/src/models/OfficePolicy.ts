import mongoose from "mongoose";

const officePolicySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 10000,
    },
    pdfStoragePath: { type: String, trim: true, maxlength: 512 },
    pdfFilename: { type: String, trim: true, maxlength: 120 },
    pdfSize: { type: Number, min: 1, max: 5 * 1024 * 1024 },
    version: { type: Number, required: true, min: 1, default: 1 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

officePolicySchema.index(
  { tenantId: 1 },
  { unique: true, name: "tenant_office_policy_unique" },
);

export default mongoose.model("OfficePolicy", officePolicySchema);
