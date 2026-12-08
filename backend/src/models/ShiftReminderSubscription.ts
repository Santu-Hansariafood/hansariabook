import mongoose from "mongoose";

const shiftReminderSubscriptionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    endpoint: { type: String, required: true },
    expirationTime: { type: Number, default: null },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
  },
  { timestamps: true },
);

shiftReminderSubscriptionSchema.index(
  { endpoint: 1 },
  { unique: true, name: "shift_reminder_endpoint_unique" },
);
shiftReminderSubscriptionSchema.index({ tenantId: 1, employeeId: 1 });

export default mongoose.model(
  "ShiftReminderSubscription",
  shiftReminderSubscriptionSchema,
);
