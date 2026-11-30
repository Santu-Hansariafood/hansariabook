import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getSupabaseClient } from "./supabaseClient";
import {
  fetchSpaceByteImageReference,
  getSpaceByteImageUrl,
  isSpaceByteStorageReference,
  uploadSpaceByteImage,
} from "./spaceByteStorageService";

const companyLogoBucket = "company-logos";

const imageExtension = (mimeType: string) =>
  mimeType === "image/jpeg"
    ? "jpg"
    : mimeType === "image/png"
      ? "png"
      : null;

const isValidImage = (mimeType: string, image: Buffer) => {
  if (mimeType === "image/jpeg")
    return image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (mimeType === "image/png")
    return image
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
};

export const uploadCompanyLogo = async (
  tenantId: string,
  image: { buffer: Buffer; mimeType: string },
) => {
  const extension = imageExtension(image.mimeType);
  if (
    !extension ||
    image.buffer.length < 12 ||
    !isValidImage(image.mimeType, image.buffer)
  ) {
    throw {
      statusCode: 400,
      message: "Upload a valid JPEG or PNG company logo",
    };
  }
  return uploadSpaceByteImage({
    scope: `company-logos/${tenantId}`,
    fileName: `${randomUUID()}.${extension}`,
    buffer: image.buffer,
    mimeType: image.mimeType,
    maxWidth: 1200,
    maxHeight: 1200,
  });
};

export const getCompanyLogoUrl = (path: string) =>
  isSpaceByteStorageReference(path)
    ? getSpaceByteImageUrl(path)
    : getSupabaseClient().storage.from(companyLogoBucket).getPublicUrl(path).data
        .publicUrl;

export const downloadCompanyLogo = async (path: string) => {
  if (isSpaceByteStorageReference(path)) {
    const image = await fetchSpaceByteImageReference(path);
    return path.endsWith(".webp") ? sharp(image).png().toBuffer() : image;
  }
  const { data, error } = await getSupabaseClient()
    .storage.from(companyLogoBucket)
    .download(path);
  if (error || !data) {
    console.error(
      "Unable to download company logo from Supabase:",
      error?.message ?? "No image data returned",
    );
    throw { statusCode: 502, message: "Unable to load the company logo" };
  }
  return Buffer.from(await data.arrayBuffer());
};

export const deleteCompanyLogo = async (path: string) => {
  if (isSpaceByteStorageReference(path)) {
    console.warn(
      "SpaceByte company logo was replaced or removed; remote deletion is not configured",
    );
    return;
  }
  const { error } = await getSupabaseClient()
    .storage.from(companyLogoBucket)
    .remove([path]);
  if (error) {
    console.error("Unable to delete company logo from Supabase:", error.message);
    throw { statusCode: 502, message: "Unable to remove the company logo" };
  }
};
