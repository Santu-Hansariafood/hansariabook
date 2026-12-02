import mongoose from "mongoose";

const meetingAttendeeSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true },
    name: { type: String, trim: true, maxlength: 120 },
    kind: { type: String, enum: ["employee", "external"], required: true },
  },
  { _id: false },
);

const meetingSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    googleEventId: { type: String },
    googleEventLink: { type: String },
    meetLink: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    agenda: { type: String, trim: true, maxlength: 120, default: "" },
    notes: { type: String, trim: true, maxlength: 8000, default: "" },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    timeZone: { type: String, required: true },
    attendees: { type: [meetingAttendeeSchema], required: true },
  },
  { timestamps: true },
);

meetingSchema.index(
  { tenantId: 1, googleEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleEventId: { $type: "string" } },
    name: "tenant_google_event_unique",
  },
);
meetingSchema.index({ tenantId: 1, startAt: -1 });

export default mongoose.model("Meeting", meetingSchema);
