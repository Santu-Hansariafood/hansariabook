import { randomUUID } from "node:crypto";
import { getSupabaseClient } from "./supabaseClient";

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
  const path = `${tenantId}/${randomUUID()}.${extension}`;
  const client = getSupabaseClient();
  const { error } = await client.storage
    .from(companyLogoBucket)
    .upload(path, new Uint8Array(image.buffer).buffer, {
      contentType: image.mimeType,
      upsert: false,
    });
  if (error) {
    console.error("Unable to upload company logo to Supabase:", error.message);
    throw { statusCode: 502, message: "Unable to save the company logo" };
  }
  return path;
};

export const getCompanyLogoUrl = (path: string) =>
  getSupabaseClient().storage.from(companyLogoBucket).getPublicUrl(path).data
    .publicUrl;

export const downloadCompanyLogo = async (path: string) => {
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
  const { error } = await getSupabaseClient()
    .storage.from(companyLogoBucket)
    .remove([path]);
  if (error) {
    console.error("Unable to delete company logo from Supabase:", error.message);
    throw { statusCode: 502, message: "Unable to remove the company logo" };
  }
};
