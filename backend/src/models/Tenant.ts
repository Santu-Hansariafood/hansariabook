import mongoose from "mongoose";

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, trim: true, maxlength: 160, default: "" },
    address: { type: String, trim: true, maxlength: 500, default: "" },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 40, default: "" },
    website: { type: String, trim: true, maxlength: 200, default: "" },
    logoPath: { type: String, maxlength: 500 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    activeEmployeeCount: { type: Number, required: true, default: 0, min: 0 },
    employeeLimit: {
      type: Number,
      min: 1,
      validate: Number.isInteger,
    },
    accessDurationDays: {
      type: Number,
      min: 1,
      validate: Number.isInteger,
    },
    accessExpiresAt: { type: Date },
    accessConfigured: { type: Boolean },
    accessGrantedAt: { type: Date },
    accessUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    hrAssignmentVersion: { type: Number, required: true, default: 0, min: 0 },
    imageRetentionMonths: { type: Number, default: 3, min: 0 },
    imageRetentionFrozenMonth: { type: String, default: "" },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

tenantSchema.index({ createdBy: 1 });

export default mongoose.model("Tenant", tenantSchema);
