import mongoose from "mongoose";

const attendanceRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    date: { type: Date, required: true },
    punchInTime: { type: Date },
    punchOutTime: { type: Date },
    punchInLocation: { type: Object },
    punchOutLocation: { type: Object },
    punchInLocationConsentAt: { type: Date },
    punchOutLocationConsentAt: { type: Date },
    locationTrackingConsentAt: { type: Date },
    locationTrackingConsentRevokedAt: { type: Date },
    locationUpdates: {
      type: [
        new mongoose.Schema(
          {
            lat: { type: Number, required: true, min: -90, max: 90 },
            lng: { type: Number, required: true, min: -180, max: 180 },
            accuracy: { type: Number, min: 0 },
            recordedAt: { type: Date, required: true, default: Date.now },
            capturedAt: { type: Date },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    punchInSource: {
      type: String,
      enum: ["mobile", "office", "manual", "face", "selfie"],
      default: "manual",
    },
    punchOutSource: {
      type: String,
      enum: ["mobile", "office", "manual", "face", "selfie"],
      default: "manual",
    },
    punchInFaceImagePath: { type: String, select: false },
    punchOutFaceImagePath: { type: String, select: false },
    punchInFaceConsentAt: { type: Date },
    punchOutFaceConsentAt: { type: Date },
    punchInSelfieReviewStatus: {
      type: String,
      enum: ["NOT_REQUIRED", "PENDING", "REVIEWED"],
      default: "NOT_REQUIRED",
    },
    punchOutSelfieReviewStatus: {
      type: String,
      enum: ["NOT_REQUIRED", "PENDING", "REVIEWED"],
      default: "NOT_REQUIRED",
    },
    stationApprovalStatus: {
      type: String,
      enum: ["NOT_REQUIRED", "PENDING", "APPROVED"],
      default: "NOT_REQUIRED",
    },
    workingHours: { type: Number },
    overtimeMinutes: { type: Number },
    lateMinutes: { type: Number, default: 0 },
    fineAmount: { type: Number, min: 0, default: 0 },
    attendanceReason: { type: String, trim: true, maxlength: 1000 },
    missedPunchOutProcessedAt: { type: Date },
    missedPunchOutOccurrence: { type: Number, min: 1 },
    missedPunchOutAutoAbsent: { type: Boolean, default: false },
    missedPunchOutLeaveBalanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LeaveBalance",
    },
    missedPunchOutLeaveDeductedAt: { type: Date },
    missedPunchOutLeaveReversedAt: { type: Date },
    status: {
      type: String,
      required: true,
      enum: [
        "IN_PROGRESS",
        "PRESENT",
        "ABSENT",
        "LATE",
        "HALF_DAY",
        "LEAVE",
        "WEEK_OFF",
        "HOLIDAY",
      ],
    },
    isActive: { type: Boolean, required: true, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

attendanceRecordSchema.index({ employeeId: 1, date: 1 }, { unique: true });
attendanceRecordSchema.index({
  tenantId: 1,
  employeeId: 1,
  date: -1,
  punchInTime: -1,
});
attendanceRecordSchema.index({ tenantId: 1, date: -1, punchInTime: -1 });
attendanceRecordSchema.index({
  tenantId: 1,
  employeeId: 1,
  date: -1,
  missedPunchOutProcessedAt: 1,
});

export default mongoose.model("AttendanceRecord", attendanceRecordSchema);
