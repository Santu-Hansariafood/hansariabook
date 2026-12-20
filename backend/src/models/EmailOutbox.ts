import mongoose from "mongoose";

const emailOutboxSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
    },
    meetingId: { type: mongoose.Schema.Types.ObjectId, ref: "Meeting" },
    type: {
      type: String,
      required: true,
      enum: [
        "OFFICE_POLICY",
        "LATE_WARNING",
        "MISSED_PUNCH_OUT_WARNING",
        "SHIFT_START_WARNING",
        "MEETING_INVITE",
      ],
    },
    dedupeKey: { type: String, required: true, maxlength: 200 },
    recipient: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    subject: { type: String, required: true, maxlength: 200 },
    text: { type: String, required: true, maxlength: 30000 },
    html: { type: String, required: true, maxlength: 70000 },
    pdfStoragePath: { type: String, maxlength: 512 },
    pdfFilename: { type: String, maxlength: 120 },
    status: {
      type: String,
      required: true,
      enum: ["PENDING", "SENDING", "SENT", "FAILED", "CANCELLED"],
      default: "PENDING",
    },
    attempts: { type: Number, required: true, min: 0, default: 0 },
    nextAttemptAt: { type: Date, required: true, default: Date.now },
    leaseId: { type: String },
    leaseExpiresAt: { type: Date },
    sentAt: { type: Date },
    lastError: { type: String, maxlength: 1000 },
  },
  { timestamps: true },
);

emailOutboxSchema.index(
  { tenantId: 1, dedupeKey: 1 },
  { unique: true, name: "tenant_email_dedupe_unique" },
);
emailOutboxSchema.index({
  status: 1,
  nextAttemptAt: 1,
  leaseExpiresAt: 1,
  createdAt: 1,
});

export default mongoose.model("EmailOutbox", emailOutboxSchema);
