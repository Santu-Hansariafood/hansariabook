import mongoose from "mongoose";

const overtimeEntrySchema = new mongoose.Schema({
  startTime: {
    type: String,
    required: true,
    match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
  },
  endTime: {
    type: String,
    required: true,
    match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
  },
  minutes: { type: Number, required: true, min: 1, max: 1439 },
  description: {
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 300,
  },
});

const overtimeTimesheetSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    workDate: { type: Date, required: true },
    entries: {
      type: [overtimeEntrySchema],
      required: true,
      validate: [
        (entries) => entries.length > 0,
        "At least one overtime entry is required",
      ],
    },
    totalMinutes: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      required: true,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId },
    reviewedAt: { type: Date },
    reviewNote: { type: String, trim: true, maxlength: 500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

overtimeTimesheetSchema.index({
  tenantId: 1,
  employeeId: 1,
  workDate: -1,
  createdAt: -1,
});
overtimeTimesheetSchema.index({
  tenantId: 1,
  status: 1,
  workDate: -1,
  createdAt: -1,
});

export default mongoose.model("OvertimeTimesheet", overtimeTimesheetSchema);
