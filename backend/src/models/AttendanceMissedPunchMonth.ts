import mongoose from "mongoose";

const attendanceMissedPunchMonthSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    missedPunchOutCount: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

attendanceMissedPunchMonthSchema.index(
  { tenantId: 1, employeeId: 1, year: 1, month: 1 },
  { unique: true, name: "tenant_employee_missed_punch_month_unique" },
);

export default mongoose.model(
  "AttendanceMissedPunchMonth",
  attendanceMissedPunchMonthSchema,
);
