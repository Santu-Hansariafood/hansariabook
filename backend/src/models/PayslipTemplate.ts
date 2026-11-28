import mongoose from "mongoose";

const payslipTemplateSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    companyName: { type: String, default: "Hansaria Book" },
    companyTagline: { type: String, default: "Attendance Management" },
    companyAddress: { type: String, default: "" },
    companyEmail: { type: String, default: "" },
    companyPhone: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    accentColor: { type: String, default: "#06b6d4" },
    headerColor: { type: String, default: "#183752" },
    documentTitle: { type: String, default: "Salary Statement" },
    footerNote: { type: String, default: "" },
    currency: { type: String, default: "INR" },
    showAttendance: { type: Boolean, default: true },
    showEmployeeCode: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

export default mongoose.model("PayslipTemplate", payslipTemplateSchema);
