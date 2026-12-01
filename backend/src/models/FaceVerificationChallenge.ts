import mongoose from "mongoose";

interface FaceVerificationChallengeRecord {
  tenantId: mongoose.Types.ObjectId;
  employeeId: mongoose.Types.ObjectId;
  nonceHash: string;
  action: "turn" | "tilt";
  expiresAt: Date;
  consumedAt?: Date;
  guidanceChecks?: number;
  lastGuidanceAt?: Date;
}

const faceVerificationChallengeSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, required: true },
    nonceHash: { type: String, required: true, unique: true },
    action: { type: String, enum: ["turn", "tilt"], required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    consumedAt: { type: Date },
    guidanceChecks: { type: Number, default: 0 },
    lastGuidanceAt: { type: Date },
  },
  { timestamps: true },
);

const FaceVerificationChallenge =
  (mongoose.models.FaceVerificationChallenge as
    | mongoose.Model<FaceVerificationChallengeRecord>
    | undefined) ||
  mongoose.model<FaceVerificationChallengeRecord>(
    "FaceVerificationChallenge",
    faceVerificationChallengeSchema,
  );

export default FaceVerificationChallenge;
