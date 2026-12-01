import "../config/loadEnvironment";
import mongoose from "mongoose";
import EmployeeFaceProfile from "../models/EmployeeFaceProfile";
import {
  downloadFaceProfileImage,
  faceEmbeddingModel,
} from "../services/faceProfileService";
import {
  extractFaceDescriptor,
  initializeFaceApi,
} from "../services/faceVerificationService";

const applyChanges = process.argv.includes("--apply");

const run = async () => {
  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;
  if (!mongoUri || !dbName) {
    throw new Error(
      "MONGODB_URI and DB_NAME must be set before migrating face templates",
    );
  }

  if (applyChanges) await initializeFaceApi();
  await mongoose.connect(mongoUri, { dbName });
  let migrated = 0;
  let failed = 0;
  let skipped = 0;
  try {
    const profiles = await EmployeeFaceProfile.find({
      embeddingModel: { $ne: faceEmbeddingModel },
    })
      .select("_id tenantId employeeId profileImagePath")
      .lean()
      .exec();
    console.log(`Face templates to migrate: ${profiles.length}`);
    if (!applyChanges) {
      console.log(
        "Dry run only. Re-run with --apply to regenerate templates from enrolled profile photos.",
      );
      return;
    }

    for (const profile of profiles) {
      const tenantId = profile.tenantId.toString();
      const employeeId = profile.employeeId.toString();
      if (!profile.profileImagePath) {
        failed += 1;
        console.error(
          `No enrolled photo is stored for employee ${employeeId}; re-enrollment is required.`,
        );
        continue;
      }

      try {
        const image = await downloadFaceProfileImage(
          tenantId,
          employeeId,
          profile.profileImagePath,
        );
        const embedding = await extractFaceDescriptor(image);
        const result = await EmployeeFaceProfile.updateOne(
          {
            _id: profile._id,
            profileImagePath: profile.profileImagePath,
            embeddingModel: { $ne: faceEmbeddingModel },
          },
          { $set: { embedding, embeddingModel: faceEmbeddingModel } },
          { runValidators: true },
        ).exec();
        if (result.matchedCount === 1) {
          migrated += 1;
        } else {
          skipped += 1;
        }
      } catch (error) {
        failed += 1;
        console.error(
          `Unable to migrate face template for employee ${employeeId}:`,
          error,
        );
      }
    }
  } finally {
    await mongoose.connection.close();
  }

  console.log(
    `Face-template migration complete: ${migrated} migrated, ${skipped} changed during migration, ${failed} failed.`,
  );
  if (failed > 0) process.exitCode = 1;
};

run().catch((error) => {
  console.error("Face-template migration failed:", error);
  process.exitCode = 1;
});
