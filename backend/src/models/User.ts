import mongoose from "mongoose";
import { employeeFieldRegex } from "../utils/employeeFieldValidation";

const userSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: function (this: { role?: string }) {
        return this.role !== "superadmin";
      },
      ref: "Tenant",
    },
    tenantIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Tenant" }],
      validate: {
        validator: (tenantIds: mongoose.Types.ObjectId[]) =>
          new Set(tenantIds.map((tenantId) => tenantId.toString())).size ===
          tenantIds.length,
        message: "Assigned companies must be unique",
      },
    },
    employeeAssignments: {
      type: Map,
      of: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],
      default: undefined,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: employeeFieldRegex.email,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: ["superadmin", "admin", "hr", "employee"],
    },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
    isActive: { type: Boolean, required: true, default: true },
    isDemo: { type: Boolean, default: false },
    demoPassword: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

userSchema.index({ tenantId: 1 });
userSchema.index({ role: 1, tenantIds: 1 });

export default mongoose.model("User", userSchema);
