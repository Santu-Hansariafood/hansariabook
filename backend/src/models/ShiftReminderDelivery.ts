import mongoose from "mongoose";

const shiftReminderDeliverySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    businessDate: { type: String, required: true },
    reminderType: {
      type: String,
      required: true,
      enum: ["SHIFT_START", "SHIFT_END"],
    },
  },
  { timestamps: true },
);

shiftReminderDeliverySchema.index(
  { tenantId: 1, employeeId: 1, businessDate: 1, reminderType: 1 },
  { unique: true, name: "shift_reminder_delivery_unique" },
);
shiftReminderDeliverySchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 7_776_000, name: "shift_reminder_delivery_expiry" },
);

export default mongoose.model(
  "ShiftReminderDelivery",
  shiftReminderDeliverySchema,
);
