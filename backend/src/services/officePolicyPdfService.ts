import { randomUUID } from "node:crypto";
import { getSupabaseClient } from "./supabaseClient";

const officePolicyBucket = "office-policies";

const getPrivateOfficePolicyBucket = async () => {
  const storage = getSupabaseClient().storage;
  const { data, error } = await storage.getBucket(officePolicyBucket);
  if (error || !data) {
    console.error(
      "Office policy storage bucket is unavailable:",
      error?.message ?? "No bucket returned",
    );
    throw {
      statusCode: 503,
      message:
        "Create a private Supabase Storage bucket named office-policies before managing policy PDFs",
    };
  }
  if (data.public) {
    throw {
      statusCode: 503,
      message: "The office-policies storage bucket must be private",
    };
  }
  return storage.from(officePolicyBucket);
};

export const uploadOfficePolicyPdf = async (
  tenantId: string,
  file: { buffer: Buffer; filename: string },
) => {
  const path = `${tenantId}/${randomUUID()}.pdf`;
  const { error } = await (await getPrivateOfficePolicyBucket())
    .upload(path, new Uint8Array(file.buffer).buffer, {
      contentType: "application/pdf",
      upsert: false,
    });
  if (error) {
    console.error("Unable to upload office policy PDF:", error.message);
    throw { statusCode: 502, message: "Unable to save the office policy PDF" };
  }
  return path;
};

export const getOfficePolicyPdfUrl = async (path: string) => {
  const { data, error } = await (await getPrivateOfficePolicyBucket())
    .createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) {
    console.error(
      "Unable to create office policy PDF preview URL:",
      error?.message ?? "No signed URL returned",
    );
    throw { statusCode: 502, message: "Unable to preview the office policy PDF" };
  }
  return data.signedUrl;
};

export const downloadOfficePolicyPdf = async (path: string) => {
  const { data, error } = await (await getPrivateOfficePolicyBucket())
    .download(path);
  if (error || !data) {
    console.error("Unable to download office policy PDF:", error?.message);
    throw { statusCode: 502, message: "Unable to attach the office policy PDF" };
  }
  return Buffer.from(await data.arrayBuffer());
};

export const deleteOfficePolicyPdf = async (path: string) => {
  const { error } = await (await getPrivateOfficePolicyBucket()).remove([path]);
  if (error) {
    console.error("Unable to remove office policy PDF:", error.message);
    throw { statusCode: 502, message: "Unable to remove the office policy PDF" };
  }
};
