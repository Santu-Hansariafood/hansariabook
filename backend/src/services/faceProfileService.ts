import { randomUUID } from "node:crypto";
import AttendanceFaceImageRegistry from "../models/AttendanceFaceImageRegistry";
import EmployeeFaceProfile from "../models/EmployeeFaceProfile";
import { getSupabaseClient } from "./supabaseClient";

type FaceProfileMetadata = {
  hasFaceProfile: boolean;
  consentAt: string | null;
};

const attendanceFaceBucket = "attendance-face-images";
const employeeFaceBucket = "employee-face-profiles";

export const isFaceStorageConfigured = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const validateFaceEmbedding = (value: unknown) => {
  if (
    !Array.isArray(value) ||
    value.length < 64 ||
    value.length > 4096 ||
    !value.every((item) => typeof item === "number" && Number.isFinite(item))
  ) {
    throw { statusCode: 400, message: "A valid face template is required" };
  }
  return value as number[];
};

export const calculateFaceSimilarity = (first: number[], second: number[]) => {
  if (first.length !== second.length || first.length < 64) return 0;
  const squaredDistance = first.reduce((sum, value, index) => {
    const difference = value - second[index];
    return sum + difference * difference;
  }, 0);
  const distance = Math.round(100 * 25 * squaredDistance) / 100;
  const normalized = (1 - Math.sqrt(distance) / 100 - 0.2) / 0.6;
  return Math.round(100 * Math.max(0, Math.min(normalized, 1))) / 100;
};

const getStoredProfile = async (tenantId: string, employeeId: string) => {
  try {
    const profile = await EmployeeFaceProfile.findOne({
      tenantId,
      employeeId,
    })
      .select("embedding consentAt profileImagePath")
      .lean()
      .exec();
    return profile
      ? {
          embedding: profile.embedding,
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
  };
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
  const client = getSupabaseClient();
  const extension =
    image.mimeType === "image/jpeg"
      ? "jpg"
      : image.mimeType === "image/png"
        ? "png"
        : "webp";
  const imagePath = `${tenantId}/${employeeId}/${randomUUID()}.${extension}`;
  const { error: uploadError } = await client.storage
    .from(employeeFaceBucket)
    .upload(imagePath, new Uint8Array(image.buffer).buffer, {
      contentType: image.mimeType,
      upsert: false,
    });
  if (uploadError) {
    console.error(
      "Unable to upload employee face profile image to Supabase:",
      uploadError.message,
    );
    throw { statusCode: 502, message: "Unable to save the face profile image" };
  }

  try {
    await EmployeeFaceProfile.findOneAndUpdate(
      { tenantId, employeeId },
      {
        $set: {
          embedding,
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
    const { error: cleanupError } = await client.storage
      .from(employeeFaceBucket)
      .remove([imagePath]);
    if (cleanupError) {
      console.error(
        "Unable to clean up failed employee face profile upload:",
        cleanupError.message,
      );
    }
    throw { statusCode: 502, message: "Unable to save the face profile" };
  }
  if (existing?.profileImagePath) {
    const { error: cleanupError } = await client.storage
      .from(employeeFaceBucket)
      .remove([existing.profileImagePath]);
    if (cleanupError) {
      console.error(
        "Unable to remove the replaced employee face profile image:",
        cleanupError.message,
      );
    }
  }
  return { hasFaceProfile: true, consentAt };
};

export const deleteFaceProfile = async (
  tenantId: string,
  employeeId: string,
) => {
  const client = getSupabaseClient();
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
    const { error: imageError } = await client.storage
      .from(employeeFaceBucket)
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
  const path = `${tenantId}/${employeeId}/${datePath}/${randomUUID()}.jpg`;
  const client = getSupabaseClient();
  try {
    await AttendanceFaceImageRegistry.create({
      objectPath: path,
      tenantId,
      employeeId,
    });
  } catch (error) {
    console.error(
      "Unable to register verified attendance face image in MongoDB:",
      error,
    );
    throw {
      statusCode: 502,
      message: "Face image storage is unavailable; attendance was not recorded",
    };
  }
  const body = new Uint8Array(image).buffer;
  const { error: uploadError } = await client.storage
    .from(attendanceFaceBucket)
    .upload(path, body, { contentType: "image/jpeg", upsert: false });
  if (uploadError) {
    console.error(
      "Unable to upload verified attendance face image to Supabase:",
      uploadError.message,
    );
    try {
      await deleteAttendanceFaceImages([path]);
    } catch (cleanupError) {
      console.error(
        "Unable to clean up failed attendance face image upload:",
        cleanupError,
      );
    }
    throw {
      statusCode: 502,
      message: "Face image storage is unavailable; attendance was not recorded",
    };
  }
  return path;
};

export const getAttendanceFaceImageUrl = async (
  tenantId: string,
  employeeId: string,
  path: string,
) => {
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
  const client = getSupabaseClient();
  const { error: storageError } = await client.storage
    .from(attendanceFaceBucket)
    .remove(paths);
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
