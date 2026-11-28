import mongoose from "mongoose";

interface GoogleOAuthStateRecord {
  stateHash: string;
  tenantId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  frontendOrigin: string;
  expiresAt: Date;
  consumedAt?: Date;
}

const googleOAuthStateSchema = new mongoose.Schema(
  {
    stateHash: { type: String, required: true, unique: true },
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    frontendOrigin: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    consumedAt: { type: Date },
  },
  { timestamps: true },
);

const GoogleOAuthState =
  (mongoose.models.GoogleOAuthState as
    | mongoose.Model<GoogleOAuthStateRecord>
    | undefined) ||
  mongoose.model<GoogleOAuthStateRecord>(
    "GoogleOAuthState",
    googleOAuthStateSchema,
  );

export default GoogleOAuthState;
