import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const getEncryptionKey = () => {
  const encoded = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim();
  if (!encoded) {
    throw new Error(
      "GOOGLE_TOKEN_ENCRYPTION_KEY must be configured to store Google Calendar credentials",
    );
  }
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error(
      "GOOGLE_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key",
    );
  }
  return key;
};

export const validateGoogleCalendarEncryptionKey = () => {
  getEncryptionKey();
};

export const encryptGoogleRefreshToken = (token: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ciphertext.toString("base64")}`;
};

export const decryptGoogleRefreshToken = (value: string) => {
  const [version, ivHex, tagHex, ciphertextBase64] = value.split(":");
  if (
    version !== "v1" ||
    !/^[a-f0-9]{24}$/i.test(ivHex ?? "") ||
    !/^[a-f0-9]{32}$/i.test(tagHex ?? "") ||
    !ciphertextBase64
  ) {
    throw new Error("Stored Google Calendar credentials are invalid");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextBase64, "base64")),
    decipher.final(),
  ]).toString("utf8");
};
