import mongoose from "mongoose";

interface EmployeeFaceProfileRecord {
  tenantId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  embedding: number[];
  embeddingModel: string;
  profileImagePath: string | null;
  consentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const employeeFaceProfileSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    embedding: {
      type: [Number],
      required: true,
      validate: {
        validator: (value: number[]) =>
          value.length === 128 &&
          value.every(Number.isFinite),
        message: "Face template must contain 128 finite numbers",
      },
    },
    embeddingModel: {
      type: String,
      enum: ["human-v1", "face-api-v1"],
      default: "human-v1",
    },
    profileImagePath: { type: String, default: null },
    consentAt: { type: Date, required: true },
  },
  { timestamps: true, collection: "employee_face_profiles" },
);

employeeFaceProfileSchema.index(
  { tenantId: 1, employeeId: 1 },
  { unique: true, name: "tenant_employee_face_profile_unique" },
);

const EmployeeFaceProfile =
  (mongoose.models.EmployeeFaceProfile as
    | mongoose.Model<EmployeeFaceProfileRecord>
    | undefined) ||
  mongoose.model<EmployeeFaceProfileRecord>(
    "EmployeeFaceProfile",
    employeeFaceProfileSchema,
  );

export default EmployeeFaceProfile;
