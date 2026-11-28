import mongoose from "mongoose";

interface AttendanceFaceImageRegistryRecord {
  objectPath: string;
  tenantId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const attendanceFaceImageRegistrySchema = new mongoose.Schema(
  {
    objectPath: { type: String, required: true, unique: true },
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "attendance_face_image_registry",
  },
);

attendanceFaceImageRegistrySchema.index({ createdAt: 1 });

const AttendanceFaceImageRegistry =
  (mongoose.models.AttendanceFaceImageRegistry as
    | mongoose.Model<AttendanceFaceImageRegistryRecord>
    | undefined) ||
  mongoose.model<AttendanceFaceImageRegistryRecord>(
    "AttendanceFaceImageRegistry",
    attendanceFaceImageRegistrySchema,
  );

export default AttendanceFaceImageRegistry;
