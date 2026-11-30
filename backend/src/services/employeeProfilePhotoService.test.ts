import assert from "node:assert/strict";
import test from "node:test";
import { validateEmployeeProfilePhoto } from "./employeeProfilePhotoService";

test("accepts supported image signatures", () => {
  const images = [
    {
      mimeType: "image/jpeg",
      buffer: Buffer.from([0xff, 0xd8, 0xff, ...new Array(9).fill(0)]),
    },
    {
      mimeType: "image/png",
      buffer: Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(4).fill(0),
      ]),
    },
    {
      mimeType: "image/webp",
      buffer: Buffer.from("RIFF0000WEBP0000"),
    },
  ];

  assert.deepEqual(
    images.map((image) => validateEmployeeProfilePhoto(image).extension),
    ["jpg", "png", "webp"],
  );
});

test("rejects mismatched, unsupported, or oversized images", () => {
  assert.throws(() =>
    validateEmployeeProfilePhoto({
      mimeType: "image/png",
      buffer: Buffer.from("RIFF0000WEBP0000"),
    }),
  );
  assert.throws(() =>
    validateEmployeeProfilePhoto({
      mimeType: "image/gif",
      buffer: Buffer.alloc(12),
    }),
  );
  assert.throws(() =>
    validateEmployeeProfilePhoto({
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
    }),
  );
});
