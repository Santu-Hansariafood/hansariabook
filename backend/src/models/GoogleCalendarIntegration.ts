import mongoose from "mongoose";

interface GoogleCalendarIntegrationRecord {
  tenantId: mongoose.Types.ObjectId;
  encryptedRefreshToken: string;
  accountEmail: string;
  calendarId: string;
  connectedAt: Date;
  connectedBy: mongoose.Types.ObjectId;
}

const googleCalendarIntegrationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    encryptedRefreshToken: { type: String, required: true, select: false },
    accountEmail: { type: String, required: true, lowercase: true },
    calendarId: { type: String, required: true, default: "primary" },
    connectedAt: { type: Date, required: true },
    connectedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

const GoogleCalendarIntegration =
  (mongoose.models.GoogleCalendarIntegration as
    | mongoose.Model<GoogleCalendarIntegrationRecord>
    | undefined) ||
  mongoose.model<GoogleCalendarIntegrationRecord>(
    "GoogleCalendarIntegration",
    googleCalendarIntegrationSchema,
  );

export default GoogleCalendarIntegration;
