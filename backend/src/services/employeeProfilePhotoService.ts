import { randomUUID } from "node:crypto";
import { getSupabaseClient } from "./supabaseClient";
import {
  getSpaceByteImageUrl,
  isSpaceByteReferenceForScope,
  isSpaceByteStorageReference,
  uploadSpaceByteImage,
} from "./spaceByteStorageService";

const employeeProfilePhotoBucket = "employee-profile-photos";
const maxProfilePhotoBytes = 5 * 1024 * 1024;

const imageFormats = {
  "image/jpeg": {
    extension: "jpg",
    matches: (image: Buffer) =>
      image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  },
  "image/png": {
    extension: "png",
    matches: (image: Buffer) =>
      image
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  "image/webp": {
    extension: "webp",
    matches: (image: Buffer) =>
      image.toString("ascii", 0, 4) === "RIFF" &&
      image.toString("ascii", 8, 12) === "WEBP",
  },
} as const;

export const validateEmployeeProfilePhoto = (
  image: { buffer: Buffer; mimeType: string },
) => {
  const format = imageFormats[image.mimeType as keyof typeof imageFormats];
  if (
    !format ||
    image.buffer.length < 12 ||
    image.buffer.length > maxProfilePhotoBytes ||
    !format.matches(image.buffer)
  ) {
    throw {
      statusCode: 400,
      message: "Upload a valid JPEG, PNG, or WebP profile photo under 5 MB",
    };
  }
  return format;
};

export const uploadEmployeeProfilePhoto = async (
  tenantId: string,
  employeeId: string,
  image: { buffer: Buffer; mimeType: string },
) => {
  const format = validateEmployeeProfilePhoto(image);
  return uploadSpaceByteImage({
    scope: `employee-profile-photos/${tenantId}/${employeeId}`,
    fileName: `${randomUUID()}.${format.extension}`,
    buffer: image.buffer,
    mimeType: image.mimeType,
    maxWidth: 512,
    maxHeight: 512,
  });
};

export const isEmployeeProfilePhotoPath = (
  tenantId: string,
  employeeId: string,
  path: string,
) =>
  path.startsWith(`${tenantId}/${employeeId}/`) ||
  isSpaceByteReferenceForScope(
    path,
    `employee-profile-photos/${tenantId}/${employeeId}`,
  );

export const getEmployeeProfilePhotoUrl = async (path: string) => {
  if (isSpaceByteStorageReference(path)) return getSpaceByteImageUrl(path);
  const { data, error } = await getSupabaseClient()
    .storage.from(employeeProfilePhotoBucket)
    .createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) {
    console.error(
      "Unable to create employee profile photo URL in Supabase:",
      error?.message ?? "No signed URL returned",
    );
    throw { statusCode: 502, message: "Unable to load the profile photo" };
  }
  return data.signedUrl;
};

export const deleteEmployeeProfilePhoto = async (path: string) => {
  if (isSpaceByteStorageReference(path)) {
    console.warn(
      "Replaced SpaceByte employee profile photo remains remotely stored; remote deletion is not configured",
    );
    return;
  }
  const { error } = await getSupabaseClient()
    .storage.from(employeeProfilePhotoBucket)
    .remove([path]);
  if (error) {
    console.error(
      "Unable to delete employee profile photo from Supabase:",
      error.message,
    );
    throw { statusCode: 502, message: "Unable to remove the profile photo" };
  }
};

export const resolveEmployeeProfilePhoto = async (employee) => {
  const value = employee.toObject ? employee.toObject() : { ...employee };
  const photoPath = value.profilePhoto;
  if (
    typeof photoPath === "string" &&
    isEmployeeProfilePhotoPath(
      value.tenantId.toString(),
      value._id.toString(),
      photoPath,
    )
  ) {
    value.profilePhoto = await getEmployeeProfilePhotoUrl(photoPath);
  }
  return value;
};
