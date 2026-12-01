import { randomUUID } from "node:crypto";
import AttendanceFaceImageRegistry from "../models/AttendanceFaceImageRegistry";
import EmployeeFaceProfile from "../models/EmployeeFaceProfile";
import { getSupabaseClient } from "./supabaseClient";
import {
  getSpaceByteImageUrl,
  isSpaceByteReferenceForScope,
  isSpaceByteStorageConfigured,
  isSpaceByteStorageReference,
  fetchSpaceByteImageReference,
  uploadSpaceByteImage,
} from "./spaceByteStorageService";
import { calculateFaceSimilarity } from "./faceVerificationRules";

type FaceProfileMetadata = {
  hasFaceProfile: boolean;
  consentAt: string | null;
  profileImageUrl: string | null;
};

const attendanceFaceBucket = "attendance-face-images";
const employeeFaceBucket = "employee-face-profiles";
export const faceEmbeddingModel = "face-api-v1";

export const isFaceStorageConfigured = () =>
  isSpaceByteStorageConfigured() ||
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const validateFaceEmbedding = (value: unknown) => {
  if (
    !Array.isArray(value) ||
    value.length !== 128 ||
    !value.every((item) => typeof item === "number" && Number.isFinite(item))
  ) {
    throw { statusCode: 400, message: "A valid face-api face descriptor is required" };
  }
  return value as number[];
};

const getStoredProfile = async (tenantId: string, employeeId: string) => {
  try {
    const profile = await EmployeeFaceProfile.findOne({
      tenantId,
      employeeId,
    })
      .select("embedding embeddingModel consentAt profileImagePath")
      .lean()
      .exec();
    return profile
      ? {
          embedding: profile.embedding,
          embeddingModel: profile.embeddingModel ?? "human-v1",
          consentAt: profile.consentAt.toISOString(),
          profileImagePath: profile.profileImagePath ?? null,
        }
      : null;
  } catch (error) {
    console.error(
      "Unable to read employee face profile from MongoDB:",
      error,
    );
    throw { statusCode: 502, message: "Face profile storage is unavailable" };
  }
};

export const getFaceProfileMetadata = async (
  tenantId: string,
  employeeId: string,
): Promise<FaceProfileMetadata> => {
  const profile = await getStoredProfile(tenantId, employeeId);
  return {
    hasFaceProfile: Boolean(profile),
    consentAt: profile?.consentAt ?? null,
    profileImageUrl:
      profile?.profileImagePath
        ? await getFaceProfileImageUrl(
            tenantId,
            employeeId,
            profile.profileImagePath,
          )
        : null,
  };
};

export const hasFaceProfile = async (
  tenantId: string,
  employeeId: string,
) => Boolean(await getStoredProfile(tenantId, employeeId));

export const getFaceProfileImageUrl = async (
  tenantId: string,
  employeeId: string,
  path: string,
) => {
  const spaceByteScope = `employee-face-profiles/${tenantId}/${employeeId}`;
  if (isSpaceByteReferenceForScope(path, spaceByteScope)) {
    return getSpaceByteImageUrl(path);
  }
  if (
    isSpaceByteStorageReference(path) ||
    !path.startsWith(`${tenantId}/${employeeId}/`)
  ) {
    throw {
      statusCode: 500,
      message: "Face profile image reference is invalid",
    };
  }
  const { data, error } = await getSupabaseClient()
    .storage.from(employeeFaceBucket)
    .createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) {
    console.error(
      "Unable to create employee face profile image URL in Supabase:",
      error?.message ?? "No signed URL returned",
    );
    throw {
      statusCode: 502,
      message: "Unable to load the enrolled face photo",
    };
  }
  return data.signedUrl;
};

export const downloadFaceProfileImage = async (
  tenantId: string,
  employeeId: string,
  imagePath: string,
) => {
  const spaceByteScope = `employee-face-profiles/${tenantId}/${employeeId}`;
  if (isSpaceByteReferenceForScope(imagePath, spaceByteScope)) {
    return fetchSpaceByteImageReference(imagePath);
  }
  if (
    isSpaceByteStorageReference(imagePath) ||
    !imagePath.startsWith(`${tenantId}/${employeeId}/`)
  ) {
    throw {
      statusCode: 500,
      message: "Face profile image reference is invalid",
    };
  }
  const { data, error } = await getSupabaseClient()
    .storage.from(employeeFaceBucket)
    .download(imagePath);
  if (error || !data) {
    console.error(
      "Unable to download employee face profile image from Supabase:",
      error?.message ?? "No image returned",
    );
    throw { statusCode: 502, message: "Unable to load the enrolled face photo" };
  }
  if (data.size > 5 * 1024 * 1024) {
    throw { statusCode: 502, message: "Enrolled face photo exceeds the size limit" };
  }
  return Buffer.from(await data.arrayBuffer());
};

export const saveFaceProfile = async (
  tenantId: string,
  employeeId: string,
  value: unknown,
  image: { buffer: Buffer; mimeType: string },
) => {
  const embedding = validateFaceEmbedding(value);
  const consentAt = new Date().toISOString();
  const existing = await getStoredProfile(tenantId, employeeId);
  const extension =
    image.mimeType === "image/jpeg"
      ? "jpg"
      : image.mimeType === "image/png"
        ? "png"
        : "webp";
  const imagePath = await uploadSpaceByteImage({
    scope: `employee-face-profiles/${tenantId}/${employeeId}`,
    fileName: `${randomUUID()}.${extension}`,
    buffer: image.buffer,
    mimeType: image.mimeType,
    maxWidth: 640,
    maxHeight: 640,
  });
  const profileImageUrl = await getFaceProfileImageUrl(
    tenantId,
    employeeId,
    imagePath,
  );

  try {
    await EmployeeFaceProfile.findOneAndUpdate(
      { tenantId, employeeId },
      {
        $set: {
          embedding,
          embeddingModel: faceEmbeddingModel,
          consentAt: new Date(consentAt),
          profileImagePath: imagePath,
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).exec();
  } catch (error) {
    console.error(
      "Unable to save employee face profile to MongoDB:",
      error,
    );
    console.warn(
      "SpaceByte face profile upload could not be removed after the MongoDB save failed",
    );
    throw { statusCode: 502, message: "Unable to save the face profile" };
  }
  if (existing?.profileImagePath) {
    try {
      if (isSpaceByteStorageReference(existing.profileImagePath)) {
        console.error(
          "Replaced SpaceByte face profile image remains remotely stored; remote deletion is not configured",
        );
      } else {
        const { error: cleanupError } = await getSupabaseClient()
          .storage.from(employeeFaceBucket)
          .remove([existing.profileImagePath]);
        if (cleanupError) {
          console.error(
            "Unable to remove the replaced employee face profile image:",
            cleanupError.message,
          );
        }
      }
    } catch (cleanupError) {
      console.error(
        "Unable to clean up the replaced employee face profile image:",
        cleanupError,
      );
    }
  }
  return {
    hasFaceProfile: true,
    consentAt,
    profileImageUrl,
  };
};

export const deleteFaceProfile = async (
  tenantId: string,
  employeeId: string,
) => {
  const profile = await getStoredProfile(tenantId, employeeId);
  try {
    await EmployeeFaceProfile.deleteOne({ tenantId, employeeId }).exec();
  } catch (error) {
    console.error(
      "Unable to delete employee face profile from MongoDB:",
      error,
    );
    throw { statusCode: 502, message: "Unable to remove the face profile" };
  }
  if (profile?.profileImagePath) {
    if (isSpaceByteStorageReference(profile.profileImagePath)) {
      console.warn(
        "Deleted SpaceByte face profile reference remains remotely stored; remote deletion is not configured",
      );
    } else {
      const { error: imageError } = await getSupabaseClient()
        .storage.from(employeeFaceBucket)
        .remove([profile.profileImagePath]);
      if (imageError) {
        console.error(
          "Unable to delete employee face profile image from Supabase:",
          imageError.message,
        );
        throw {
          statusCode: 502,
          message:
            "The face template was removed, but its stored image could not be deleted",
        };
      }
    }
  }
};

export const uploadAttendanceFaceImage = async (
  tenantId: string,
  employeeId: string,
  image: Buffer,
  attendanceDate: Date,
) => {
  const year = attendanceDate.getFullYear();
  const month = String(attendanceDate.getMonth() + 1).padStart(2, "0");
  const day = String(attendanceDate.getDate()).padStart(2, "0");
  const datePath = `${year}/${month}/${day}`;
  const imagePath = await uploadSpaceByteImage({
    scope: `attendance-face-images/${tenantId}/${employeeId}/${datePath}`,
    fileName: `${randomUUID()}.jpg`,
    buffer: image,
    mimeType: "image/jpeg",
    maxWidth: 640,
    maxHeight: 640,
  });
  try {
    await AttendanceFaceImageRegistry.create({
      objectPath: imagePath,
      tenantId,
      employeeId,
    });
  } catch (error) {
    console.error(
      "Unable to register verified attendance face image in MongoDB:",
      error,
    );
    console.warn(
      "SpaceByte attendance image could not be removed after the MongoDB retention record failed",
    );
    throw {
      statusCode: 502,
      message: "Face image storage is unavailable; attendance was not recorded",
    };
  }
  return imagePath;
};

export const getAttendanceFaceImageUrl = async (
  tenantId: string,
  employeeId: string,
  path: string,
) => {
  if (
    isSpaceByteReferenceForScope(
      path,
      `attendance-face-images/${tenantId}/${employeeId}`,
    )
  ) {
    return getSpaceByteImageUrl(path);
  }
  if (isSpaceByteStorageReference(path)) {
    throw {
      statusCode: 500,
      message: "Attendance face image reference is invalid",
    };
  }
  if (!path.startsWith(`${tenantId}/${employeeId}/`)) {
    throw {
      statusCode: 500,
      message: "Attendance face image reference is invalid",
    };
  }
  const { data, error } = await getSupabaseClient()
    .storage.from(attendanceFaceBucket)
    .createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) {
    console.error(
      "Unable to create attendance face image URL in Supabase:",
      error?.message ?? "No signed URL returned",
    );
    throw {
      statusCode: 502,
      message: "Unable to load attendance face images",
    };
  }
  return data.signedUrl;
};

export const deleteAttendanceFaceImages = async (paths: string[]) => {
  if (paths.length === 0) return;
  const legacyPaths = paths.filter((path) => !isSpaceByteStorageReference(path));
  const spaceBytePaths = paths.filter(isSpaceByteStorageReference);
  if (spaceBytePaths.length > 0) {
    console.warn(
      `${spaceBytePaths.length} expired SpaceByte attendance image(s) will remain remotely stored because remote deletion is not configured`,
    );
  }
  if (legacyPaths.length > 0) {
    const { error: storageError } = await getSupabaseClient()
      .storage.from(attendanceFaceBucket)
      .remove(legacyPaths);
    if (storageError) {
      console.error(
        "Unable to delete expired attendance face images from Supabase:",
        storageError.message,
      );
      throw {
        statusCode: 502,
        message: "Unable to remove expired attendance face images",
      };
    }
  }
  try {
    await AttendanceFaceImageRegistry.deleteMany({
      objectPath: { $in: paths },
    }).exec();
  } catch (error) {
    console.error(
      "Unable to remove deleted attendance face images from MongoDB:",
      error,
    );
    throw {
      statusCode: 502,
      message: "Unable to update attendance face image retention records",
    };
  }
};

export const listExpiredAttendanceFaceImages = async (
  cutoff: Date,
  limit: number,
) => {
  try {
    const records = await AttendanceFaceImageRegistry.find({
      createdAt: { $lt: cutoff },
    })
      .select("objectPath -_id")
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean()
      .exec();
    return records.map((item) => item.objectPath);
  } catch (error) {
    console.error(
      "Unable to find expired attendance face images in MongoDB:",
      error,
    );
    throw {
      statusCode: 502,
      message: "Unable to check attendance face image retention",
    };
  }
};

export const verifyFaceProfiles = async (
  tenantId: string,
  employeeId: string,
  values: unknown[],
) => {
  const candidates = values.map(validateFaceEmbedding);
  const profile = await getStoredProfile(tenantId, employeeId);
  if (!profile)
    throw { statusCode: 404, message: "No consented face profile is enrolled" };
  if (profile.embeddingModel !== faceEmbeddingModel) {
    throw {
      statusCode: 409,
      apiCode: "FACE_TEMPLATE_MIGRATION_REQUIRED",
      message:
        "The enrolled face template needs an update. Ask an administrator to complete the face-template migration.",
    };
  }
  const enrolled = validateFaceEmbedding(profile.embedding);
  return candidates.map((candidate) =>
    calculateFaceSimilarity(enrolled, candidate),
  );
};

export const verifyFaceProfile = async (
  tenantId: string,
  employeeId: string,
  value: unknown,
) => (await verifyFaceProfiles(tenantId, employeeId, [value]))[0];
