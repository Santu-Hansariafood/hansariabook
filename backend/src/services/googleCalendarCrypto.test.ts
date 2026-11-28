import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import {
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
} from "./googleCalendarCrypto";

test("encrypts Google refresh tokens and decrypts them only with the key", () => {
  const previousKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  process.env.GOOGLE_TOKEN_ENCRYPTION_KEY =
    randomBytes(32).toString("base64");
  try {
    const encrypted = encryptGoogleRefreshToken("refresh-token-value");
    assert.notEqual(encrypted, "refresh-token-value");
    assert.equal(decryptGoogleRefreshToken(encrypted), "refresh-token-value");

    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY =
      randomBytes(32).toString("base64");
    assert.throws(() => decryptGoogleRefreshToken(encrypted));
  } finally {
    if (previousKey === undefined) {
      delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = previousKey;
    }
  }
});
