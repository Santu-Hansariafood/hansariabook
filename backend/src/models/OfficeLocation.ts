import mongoose from "mongoose";

const officeLocationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);

officeLocationSchema.index(
  { tenantId: 1 },
  { unique: true, name: "tenant_office_location_unique" },
);

export default mongoose.model("OfficeLocation", officeLocationSchema);
