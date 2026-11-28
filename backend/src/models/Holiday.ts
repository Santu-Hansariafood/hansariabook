import mongoose from "mongoose";

const holidaySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true },
);

holidaySchema.index(
  { tenantId: 1, date: 1 },
  { unique: true, name: "tenant_holiday_date_unique" },
);

export default mongoose.model("Holiday", holidaySchema);
