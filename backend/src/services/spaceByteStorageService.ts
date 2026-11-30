import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import path from "node:path";
import sharp from "sharp";

const imageMimeTypes = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;
const mimeExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
const maxImageBytes = 5 * 1024 * 1024;
const imageUrlLifetimeSeconds = 60 * 60;
const supportedInputFormats = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export const isSpaceByteStorageConfigured = () =>
  Boolean(
    process.env.SPACEBYTE_ENDPOINT?.trim() &&
      process.env.SPACEBYTE_API_TOKEN?.trim() &&
      process.env.SPACEBYTE_BUCKET?.trim(),
  );

const getSpaceByteConfig = () => {
  const endpoint = (
    process.env.SPACEBYTE_ENDPOINT || "https://spacebyte.in/api/v1"
  ).trim().replace(/\/+$/, "");
  const token = process.env.SPACEBYTE_API_TOKEN?.trim();
  const bucket = process.env.SPACEBYTE_BUCKET?.trim();
  if (!token || !bucket) {
    throw {
      statusCode: 503,
      message: "SpaceByte storage is not configured on the server",
    };
  }
  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw { statusCode: 503, message: "SpaceByte endpoint is invalid" };
  }
  if (
    parsedEndpoint.protocol !== "https:" ||
    parsedEndpoint.username ||
    parsedEndpoint.password
  ) {
    throw { statusCode: 503, message: "SpaceByte endpoint must use HTTPS" };
  }
  return { endpoint, token, bucket };
};

const getApiHeaders = (token: string) => ({
  Accept: "application/json",
  Authorization: `Bearer ${token}`,
  "X-API-Key": token,
});

const sanitizePathSegment = (value: string) =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^[-_.]+|[-_.]+$/g, "")
    .slice(0, 100) || "file";

export const isSpaceByteStorageReference = (value: string) =>
  value.startsWith("spacebyte:");

export const isSpaceByteReferenceForScope = (
  value: string,
  scope: string,
) => value.startsWith(`spacebyte:${scope}/`);

const makeStorageReference = (
  scope: string,
  fileId: string,
  mimeType: string,
) => {
  if (!/^[A-Za-z0-9._-]{1,256}$/.test(fileId)) {
    throw {
      statusCode: 502,
      message: "SpaceByte returned an unsupported image identifier",
    };
  }
  const extension = mimeExtensions[mimeType as keyof typeof mimeExtensions];
  if (!extension) {
    throw { statusCode: 502, message: "SpaceByte returned an unsupported image" };
  }
  const safeScope = scope
    .split("/")
    .map(sanitizePathSegment)
    .filter(Boolean)
    .join("/");
  return `spacebyte:${safeScope}/${encodeURIComponent(fileId)}.${extension}`;
};

const readStorageReference = (reference: string) => {
  if (!isSpaceByteStorageReference(reference)) return null;
  const key = reference.slice("spacebyte:".length);
  const separator = key.lastIndexOf("/");
  const filename = key.slice(separator + 1);
  const extensionSeparator = filename.lastIndexOf(".");
  if (separator <= 0 || extensionSeparator <= 0) {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  const extension = filename.slice(extensionSeparator + 1) as keyof typeof imageMimeTypes;
  const mimeType = imageMimeTypes[extension];
  if (!mimeType) {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  let fileId: string;
  try {
    fileId = decodeURIComponent(filename.slice(0, extensionSeparator));
  } catch {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  if (!/^[A-Za-z0-9._-]{1,256}$/.test(fileId)) {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  return { fileId, mimeType };
};

const getUrlSigningSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw {
      statusCode: 503,
      message: "Image URL signing is not configured on the server",
    };
  }
  return secret;
};

const signImageUrl = (fileId: string, mimeType: string, expires: number) =>
  createHmac("sha256", getUrlSigningSecret())
    .update(`${fileId}\n${mimeType}\n${expires}`)
    .digest("hex");

export const getSpaceByteImageUrl = (reference: string) => {
  const stored = readStorageReference(reference);
  if (!stored) {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  const expires = Math.floor(Date.now() / 1000) + imageUrlLifetimeSeconds;
  const signature = signImageUrl(stored.fileId, stored.mimeType, expires);
  const query = new URLSearchParams({
    type: stored.mimeType,
    expires: String(expires),
    signature,
  });
  const appOrigin =
    process.env.NODE_ENV === "production"
      ? process.env.API_PUBLIC_URL?.trim()
      : process.env.CORS_ORIGINS?.split(",")[0]?.trim() ||
        "http://localhost:9000";
  if (!appOrigin) {
    throw {
      statusCode: 503,
      message: "API_PUBLIC_URL is not configured for production media links",
    };
  }
  return new URL(
    `/media/spacebyte/${encodeURIComponent(stored.fileId)}?${query}`,
    appOrigin,
  ).toString();
};

export const verifySpaceByteImageUrl = (
  fileId: string,
  mimeType: string,
  expiresValue: string,
  signature: string,
  nowSeconds = Math.floor(Date.now() / 1000),
) => {
  if (
    !Object.values(imageMimeTypes).includes(
      mimeType as (typeof imageMimeTypes)[keyof typeof imageMimeTypes],
    ) ||
    !/^[A-Za-z0-9._-]{1,256}$/.test(fileId) ||
    !/^\d{1,12}$/.test(expiresValue) ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }
  const expires = Number(expiresValue);
  if (
    !Number.isSafeInteger(expires) ||
    expires <= nowSeconds ||
    expires > nowSeconds + imageUrlLifetimeSeconds + 5
  ) {
    return false;
  }
  const expected = Buffer.from(signImageUrl(fileId, mimeType, expires), "hex");
  const actual = Buffer.from(signature, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const extractFileId = (responseBody: unknown) => {
  if (!responseBody || typeof responseBody !== "object") return null;
  const body = responseBody as Record<string, unknown>;
  const candidates = [
    body,
    body.file,
    body.fileEntry,
    body.upload,
    body.data,
    body.result,
    typeof body.data === "object" && body.data
      ? (body.data as Record<string, unknown>).file
      : undefined,
    typeof body.data === "object" && body.data
      ? (body.data as Record<string, unknown>).fileEntry
      : undefined,
    typeof body.result === "object" && body.result
      ? (body.result as Record<string, unknown>).file
      : undefined,
  ];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const item = candidate as Record<string, unknown>;
    const id =
      item.fileEntryId ??
      item.fileId ??
      item.file_id ??
      item.id ??
      item._id;
    if (
      (typeof id === "string" && /^[A-Za-z0-9._-]{1,256}$/.test(id.trim())) ||
      (typeof id === "number" && Number.isFinite(id))
    ) {
      return String(id).trim();
    }
  }
  return null;
};

export const compressImageForSpaceByte = async (
  buffer: Buffer,
  mimeType: string,
  {
    maxWidth = 1280,
    maxHeight = 1280,
  }: { maxWidth?: number; maxHeight?: number } = {},
) => {
  const expectedFormat =
    supportedInputFormats[mimeType as keyof typeof supportedInputFormats];
  if (
    !expectedFormat ||
    buffer.length < 12 ||
    buffer.length > maxImageBytes ||
    !Number.isInteger(maxWidth) ||
    !Number.isInteger(maxHeight) ||
    maxWidth < 1 ||
    maxHeight < 1
  ) {
    throw { statusCode: 400, message: "Upload a valid image under 5 MB" };
  }

  try {
    const image = sharp(buffer, {
      failOn: "error",
      limitInputPixels: 20_000_000,
    });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat) {
      throw { statusCode: 400, message: "Image content does not match its format" };
    }
    const compressed = await image
      .rotate()
      .resize({
        width: maxWidth,
        height: maxHeight,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 78, effort: 4, smartSubsample: true })
      .toBuffer();
    if (!compressed.length || compressed.length > maxImageBytes) {
      throw { statusCode: 400, message: "Unable to compress the image" };
    }
    return compressed;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "statusCode" in error
    ) {
      throw error;
    }
    throw {
      statusCode: 400,
      message: "Image is invalid or exceeds supported dimensions",
    };
  }
};

export const uploadSpaceByteImage = async ({
  scope,
  fileName,
  buffer,
  mimeType,
  maxWidth,
  maxHeight,
}: {
  scope: string;
  fileName: string;
  buffer: Buffer;
  mimeType: string;
  maxWidth?: number;
  maxHeight?: number;
}) => {
  const { endpoint, token, bucket } = getSpaceByteConfig();
  const compressedImage = await compressImageForSpaceByte(buffer, mimeType, {
    maxWidth,
    maxHeight,
  });
  const safeBaseName = path
    .basename(fileName, path.extname(fileName))
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  const safeName = `${safeBaseName}.webp`;
  if (
    !safeBaseName ||
    safeBaseName === "." ||
    safeBaseName === ".." ||
    !safeName
  ) {
    throw { statusCode: 400, message: "A valid image filename is required" };
  }
  const safeScope = scope
    .split("/")
    .map(sanitizePathSegment)
    .filter(Boolean)
    .join("/");
  const relativePath = [
    bucket.split("/").map(sanitizePathSegment).join("/"),
    safeScope,
    `${randomUUID()}.webp`,
  ]
    .filter(Boolean)
    .join("/");
  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(compressedImage)], { type: "image/webp" }),
    safeName,
  );
  form.append("relativePath", relativePath);
  form.append("path", relativePath);
  form.append("folder", path.posix.dirname(relativePath));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  let response: Response;
  try {
    response = await fetch(`${endpoint}/uploads`, {
      method: "POST",
      headers: getApiHeaders(token),
      body: form,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw { statusCode: 504, message: "SpaceByte image upload timed out" };
    }
    console.error("Unable to reach SpaceByte for image upload:", error);
    throw { statusCode: 502, message: "Unable to upload the image to SpaceByte" };
  } finally {
    clearTimeout(timeout);
  }

  let responseBody: unknown;
  try {
    const text = await response.text();
    responseBody = text ? JSON.parse(text) : null;
  } catch {
    responseBody = null;
  }
  if (!response.ok) {
    console.error("SpaceByte image upload failed with status", response.status);
    throw {
      statusCode: 502,
      message:
        response.status === 401 || response.status === 403
          ? "SpaceByte authentication failed; check the server API token"
          : "Unable to upload the image to SpaceByte",
    };
  }
  const fileId = extractFileId(responseBody);
  if (!fileId) {
    console.error("SpaceByte image upload response did not contain a file ID");
    throw {
      statusCode: 502,
      message: "SpaceByte did not return an image identifier",
    };
  }
  return makeStorageReference(scope, fileId, "image/webp");
};

export const downloadSpaceByteImage = async (
  fileId: string,
  mimeType: string,
) => {
  const { endpoint, token } = getSpaceByteConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetch(
      `${endpoint}/file-entries/${encodeURIComponent(fileId)}`,
      {
        method: "GET",
        headers: {
          ...getApiHeaders(token),
          Accept: mimeType,
        },
        signal: controller.signal,
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw { statusCode: 504, message: "SpaceByte image fetch timed out" };
    }
    console.error("Unable to reach SpaceByte for image fetch:", error);
    throw { statusCode: 502, message: "Unable to fetch the image from SpaceByte" };
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    console.error("SpaceByte image fetch failed with status", response.status);
    throw { statusCode: 502, message: "Unable to fetch the image from SpaceByte" };
  }
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxImageBytes) {
    throw { statusCode: 502, message: "SpaceByte returned an oversized image" };
  }
  if (!response.body) {
    throw { statusCode: 502, message: "SpaceByte returned an invalid image" };
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxImageBytes) {
      await reader.cancel();
      throw { statusCode: 502, message: "SpaceByte returned an oversized image" };
    }
    chunks.push(Buffer.from(value));
  }
  const buffer = Buffer.concat(chunks, totalBytes);
  if (!buffer.length) {
    throw { statusCode: 502, message: "SpaceByte returned an invalid image" };
  }
  const remoteType = response.headers.get("content-type")?.split(";")[0].trim();
  if (remoteType && remoteType !== mimeType && remoteType !== "application/octet-stream") {
    throw { statusCode: 502, message: "SpaceByte returned an invalid image type" };
  }
  return buffer;
};

export const fetchSpaceByteImageReference = (reference: string) => {
  const stored = readStorageReference(reference);
  if (!stored) {
    throw { statusCode: 500, message: "SpaceByte image reference is invalid" };
  }
  return downloadSpaceByteImage(stored.fileId, stored.mimeType);
};
