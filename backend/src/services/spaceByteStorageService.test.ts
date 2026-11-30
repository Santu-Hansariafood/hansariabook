import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { getFaceProfileImageUrl } from "./faceProfileService";
import {
  compressImageForSpaceByte,
  fetchSpaceByteImageReference,
  getSpaceByteImageUrl,
  uploadSpaceByteImage,
  verifySpaceByteImageUrl,
} from "./spaceByteStorageService";

test("uploads and fetches image bytes through the authenticated SpaceByte API", async () => {
  const keys = [
    "SPACEBYTE_ENDPOINT",
    "SPACEBYTE_API_TOKEN",
    "SPACEBYTE_BUCKET",
  ] as const;
  const previousValues = new Map(keys.map((key) => [key, process.env[key]]));
  const previousFetch = globalThis.fetch;
  process.env.SPACEBYTE_ENDPOINT = "https://spacebyte.in/api/v1";
  process.env.SPACEBYTE_API_TOKEN = "private-test-token";
  process.env.SPACEBYTE_BUCKET = "hansariabook";

  const sourceImage = await sharp({
    create: {
      width: 80,
      height: 60,
      channels: 3,
      background: { r: 30, g: 60, b: 90 },
    },
  })
    .jpeg()
    .toBuffer();
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    requests.push({ url, init });
    if (init?.method === "POST") {
      return new Response(JSON.stringify({ data: { id: "file-123" } }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(Buffer.from([0x52, 0x49, 0x46, 0x46]), {
      headers: { "Content-Type": "image/webp" },
    });
  };
  try {
    const reference = await uploadSpaceByteImage({
      scope: "company-logos/tenant-123",
      fileName: "logo.jpg",
      buffer: sourceImage,
      mimeType: "image/jpeg",
    });
    const image = await fetchSpaceByteImageReference(reference);

    assert.equal(
      reference,
      "spacebyte:company-logos/tenant-123/file-123.webp",
    );
    assert.equal(image.length, 4);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].url, "https://spacebyte.in/api/v1/uploads");
    assert.equal(requests[1].url, "https://spacebyte.in/api/v1/file-entries/file-123");
    for (const request of requests) {
      const headers = new Headers(request.init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer private-test-token");
      assert.equal(headers.get("X-API-Key"), "private-test-token");
    }
    const form = requests[0].init?.body as FormData;
    assert.equal(form instanceof FormData, true);
    assert.equal((form.get("file") as Blob).type, "image/webp");
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of previousValues) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("compresses and bounds image dimensions before upload", async () => {
  const original = await sharp({
    create: {
      width: 1600,
      height: 1200,
      channels: 3,
      background: { r: 30, g: 60, b: 90 },
    },
  })
    .png()
    .toBuffer();
  const compressed = await compressImageForSpaceByte(
    original,
    "image/png",
    { maxWidth: 512, maxHeight: 512 },
  );
  const metadata = await sharp(compressed).metadata();

  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 384);
  assert.ok(compressed.length < original.length);
});

test("SpaceByte image URLs are signed, scoped to a file, and time limited", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.JWT_SECRET;
  const previousOrigins = process.env.CORS_ORIGINS;
  const previousApiPublicUrl = process.env.API_PUBLIC_URL;
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-signing-secret";
  process.env.CORS_ORIGINS = "https://hansariabook.in";
  try {
    const url = new URL(
      getSpaceByteImageUrl("spacebyte:employee-profile-photos/tenant/employee/file-123.jpg"),
    );
    const fileId = url.pathname.split("/").pop() ?? "";
    const mimeType = url.searchParams.get("type") ?? "";
    const expires = url.searchParams.get("expires") ?? "";
    const signature = url.searchParams.get("signature") ?? "";

    assert.equal(url.origin, "https://hansariabook.in");
    assert.equal(fileId, "file-123");
    assert.equal(
      verifySpaceByteImageUrl(fileId, mimeType, expires, signature),
      true,
    );
    assert.equal(
      verifySpaceByteImageUrl("another-file", mimeType, expires, signature),
      false,
    );
    assert.equal(
      verifySpaceByteImageUrl(
        fileId,
        mimeType,
        String(Math.floor(Date.now() / 1000) - 1),
        signature,
      ),
      false,
    );
    process.env.NODE_ENV = "production";
    process.env.API_PUBLIC_URL = "https://api.hansariabook.in";
    const productionUrl = new URL(
      getSpaceByteImageUrl("spacebyte:employee-profile-photos/tenant/employee/file-123.jpg"),
    );
    assert.equal(productionUrl.origin, "https://api.hansariabook.in");
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previousOrigins;
    if (previousApiPublicUrl === undefined) delete process.env.API_PUBLIC_URL;
    else process.env.API_PUBLIC_URL = previousApiPublicUrl;
  }
});

test("face profile URLs only expose the enrolled employee's scoped image", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousSecret = process.env.JWT_SECRET;
  const previousOrigins = process.env.CORS_ORIGINS;
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-signing-secret";
  process.env.CORS_ORIGINS = "https://hansariabook.in";
  try {
    const url = new URL(
      await getFaceProfileImageUrl(
        "tenant-123",
        "employee-456",
        "spacebyte:employee-face-profiles/tenant-123/employee-456/file-123.jpg",
      ),
    );
    assert.equal(url.origin, "https://hansariabook.in");
    assert.equal(url.pathname, "/media/spacebyte/file-123");

    await assert.rejects(
      getFaceProfileImageUrl(
        "tenant-123",
        "employee-456",
        "spacebyte:employee-face-profiles/tenant-other/employee-456/file-123.jpg",
      ),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        error.statusCode === 500,
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = previousOrigins;
  }
});
