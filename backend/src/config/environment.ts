import { createPrivateKey, createPublicKey } from "node:crypto";
import { validateEmployeePiiEncryptionKey } from "../services/employeeRegistrationService";
import { validateGoogleCalendarEncryptionKey } from "../services/googleCalendarCrypto";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";

const isProduction = () => process.env.NODE_ENV === "production";

const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be configured`);
  return value;
};

const parseOrigins = (value: string) =>
  value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error("CORS_ORIGINS must contain valid origin URLs");
      }
      if (
        parsed.origin !== origin ||
        parsed.username ||
        parsed.password ||
        parsed.search ||
        parsed.hash ||
        (isProduction() && parsed.protocol !== "https:")
      ) {
        throw new Error(
          "CORS_ORIGINS must contain exact origins and use HTTPS in production",
        );
      }
      return parsed.origin;
    });

export const getAllowedOrigins = () => {
  const configured = process.env.CORS_ORIGINS?.trim();
  if (isProduction() && !configured) required("CORS_ORIGINS");
  return parseOrigins(
    configured || "http://localhost:9000,http://127.0.0.1:9000",
  );
};

export const getTrustProxyHops = () => {
  const value = process.env.TRUST_PROXY_HOPS;
  if (!value) return 0;
  if (!/^\d+$/.test(value))
    throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
  const hops = Number(value);
  if (!Number.isSafeInteger(hops) || hops > 10) {
    throw new Error("TRUST_PROXY_HOPS must be between 0 and 10");
  }
  return hops;
};

const validateWebPushConfiguration = () => {
  const names = [
    "WEB_PUSH_VAPID_PUBLIC_KEY",
    "WEB_PUSH_VAPID_PRIVATE_KEY",
    "WEB_PUSH_VAPID_SUBJECT",
  ];
  const configured = names.filter((name) =>
    Boolean(process.env[name]?.trim()),
  );
  if (configured.length === 0) return;
  if (configured.length !== names.length) {
    throw new Error(
      `${names.join(", ")} must be configured together`,
    );
  }
  if (!/^[A-Za-z0-9_-]{80,90}$/.test(required(names[0]))) {
    throw new Error("WEB_PUSH_VAPID_PUBLIC_KEY is not a valid VAPID public key");
  }
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(required(names[1]))) {
    throw new Error("WEB_PUSH_VAPID_PRIVATE_KEY is not a valid VAPID private key");
  }
  const subject = required(names[2]);
  if (subject.startsWith("mailto:")) {
    if (!isValidEmailAddress(subject.slice("mailto:".length))) {
      throw new Error("WEB_PUSH_VAPID_SUBJECT must be a valid mailto: address or HTTPS URL");
    }
  } else {
    let parsedSubject: URL;
    try {
      parsedSubject = new URL(subject);
    } catch {
      throw new Error("WEB_PUSH_VAPID_SUBJECT must be a valid mailto: address or HTTPS URL");
    }
    if (
      parsedSubject.protocol !== "https:" ||
      parsedSubject.username ||
      parsedSubject.password ||
      parsedSubject.search ||
      parsedSubject.hash
    ) {
      throw new Error("WEB_PUSH_VAPID_SUBJECT must be a valid mailto: address or HTTPS URL");
    }
  }
  try {
    const publicKeyBytes = Buffer.from(required(names[0]), "base64url");
    const privateKeyBytes = Buffer.from(required(names[1]), "base64url");
    if (
      publicKeyBytes.length !== 65 ||
      publicKeyBytes[0] !== 4 ||
      privateKeyBytes.length !== 32
    ) {
      throw new Error("Invalid VAPID key lengths");
    }
    const publicX = publicKeyBytes.subarray(1, 33).toString("base64url");
    const publicY = publicKeyBytes.subarray(33).toString("base64url");
    const privateKey = createPrivateKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: publicX,
        y: publicY,
        d: privateKeyBytes.toString("base64url"),
      },
      format: "jwk",
    });
    const derivedPublicKey = createPublicKey(privateKey).export({
      format: "jwk",
    }) as { x?: string; y?: string };
    if (derivedPublicKey.x !== publicX || derivedPublicKey.y !== publicY) {
      throw new Error("VAPID public and private keys do not match");
    }
  } catch {
    throw new Error(
      "WEB_PUSH_VAPID_PUBLIC_KEY and WEB_PUSH_VAPID_PRIVATE_KEY must be a matching VAPID key pair",
    );
  }
};

export const validateEnvironment = () => {
  validateEmployeePiiEncryptionKey();

  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv && !["development", "test", "production"].includes(nodeEnv)) {
    throw new Error("NODE_ENV must be development, test, or production");
  }

  const port = process.env.PORT;
  if (
    port &&
    (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
  ) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  const mongoUri = process.env.MONGODB_URI?.trim();
  if (mongoUri && !/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
    throw new Error(
      "MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme",
    );
  }
  const databaseName = process.env.DB_NAME?.trim();
  if (
    databaseName &&
    (databaseName.length > 64 || /[\\/. "$]/.test(databaseName))
  ) {
    throw new Error(
      "DB_NAME contains unsupported MongoDB database-name characters",
    );
  }

  const demoAdminEmail = process.env.DEMO_ADMIN_EMAIL?.trim();
  const demoAdminOtp = process.env.DEMO_ADMIN_OTP?.trim();
  if (Boolean(demoAdminEmail) !== Boolean(demoAdminOtp)) {
    throw new Error(
      "DEMO_ADMIN_EMAIL and DEMO_ADMIN_OTP must be configured together",
    );
  }
  if (isProduction() && (demoAdminEmail || demoAdminOtp)) {
    throw new Error("Demo admin credentials must not be configured in production");
  }
  if (demoAdminEmail && !isValidEmailAddress(demoAdminEmail)) {
    throw new Error("DEMO_ADMIN_EMAIL must be a valid email address");
  }
  if (demoAdminOtp && !/^\d{6}$/.test(demoAdminOtp)) {
    throw new Error("DEMO_ADMIN_OTP must be exactly six digits");
  }

  const sameSite = process.env.AUTH_COOKIE_SAME_SITE;
  if (sameSite && !["lax", "none"].includes(sameSite)) {
    throw new Error('AUTH_COOKIE_SAME_SITE must be either "lax" or "none"');
  }
  if (
    process.env.SMTP_SECURE &&
    !["true", "false"].includes(process.env.SMTP_SECURE)
  ) {
    throw new Error('SMTP_SECURE must be either "true" or "false"');
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (Boolean(supabaseUrl) !== Boolean(supabaseKey)) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured together",
    );
  }
  if (supabaseUrl) {
    let parsed: URL;
    try {
      parsed = new URL(supabaseUrl);
    } catch {
      throw new Error("SUPABASE_URL must be a valid URL");
    }
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error(
        "SUPABASE_URL must be an HTTP(S) URL without embedded credentials",
      );
    }
    if (parsed.protocol !== "https:" && isProduction()) {
      throw new Error("SUPABASE_URL must use HTTPS in production");
    }
  }

  const spaceByteCredentials = [
    "SPACEBYTE_ENDPOINT",
    "SPACEBYTE_API_TOKEN",
    "SPACEBYTE_BUCKET",
  ];
  const configuredSpaceByteCredentials = spaceByteCredentials.filter((name) =>
    Boolean(process.env[name]?.trim()),
  );
  if (
    configuredSpaceByteCredentials.length > 0 &&
    configuredSpaceByteCredentials.length !== spaceByteCredentials.length
  ) {
    throw new Error(
      "SPACEBYTE_ENDPOINT, SPACEBYTE_API_TOKEN, and SPACEBYTE_BUCKET must be configured together",
    );
  }
  for (const name of ["SPACEBYTE_ENDPOINT", "SPACEBYTE_BASE_URL"]) {
    const value = process.env[name]?.trim();
    if (!value) continue;
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error(`${name} must be a valid URL`);
    }
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      (isProduction() && parsed.protocol !== "https:")
    ) {
      throw new Error(
        `${name} must be an HTTP(S) URL without credentials, query, or fragment and use HTTPS in production`,
      );
    }
  }

  const apiPublicUrl = process.env.API_PUBLIC_URL?.trim();
  if (apiPublicUrl) {
    let parsed: URL;
    try {
      parsed = new URL(apiPublicUrl);
    } catch {
      throw new Error("API_PUBLIC_URL must be a valid URL");
    }
    if (
      parsed.origin !== apiPublicUrl.replace(/\/+$/, "") ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      (isProduction() && parsed.protocol !== "https:")
    ) {
      throw new Error(
        "API_PUBLIC_URL must be an exact origin and use HTTPS in production",
      );
    }
  }

  const smtpValues = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "MAIL_FROM",
  ];
  const configuredSmtpValues = smtpValues.filter((name) =>
    Boolean(process.env[name]?.trim()),
  );
  if (
    configuredSmtpValues.length > 0 &&
    configuredSmtpValues.length !== smtpValues.length
  ) {
    throw new Error(
      "SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and MAIL_FROM must be configured together",
    );
  }
  if (configuredSmtpValues.length === smtpValues.length) {
    const smtpPort = Number(process.env.SMTP_PORT);
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
      throw new Error("SMTP_PORT must be an integer between 1 and 65535");
    }
    const from = process.env.MAIL_FROM?.trim() || "";
    const fromAddress = from.match(/<([^<>]+)>$/)?.[1] || from;
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(fromAddress)) {
      throw new Error("MAIL_FROM must be a valid email address");
    }
  }

  const googleCalendarCredentials = [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_TOKEN_ENCRYPTION_KEY",
  ];
  const configuredGoogleCredentials = googleCalendarCredentials.filter((name) =>
    Boolean(process.env[name]?.trim()),
  );
  if (
    configuredGoogleCredentials.length > 0 &&
    (configuredGoogleCredentials.length !== googleCalendarCredentials.length ||
      !process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim())
  ) {
    throw new Error(
      "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI, and GOOGLE_TOKEN_ENCRYPTION_KEY must be configured together",
    );
  }
  if (configuredGoogleCredentials.length === googleCalendarCredentials.length) {
    const redirectUri = required("GOOGLE_OAUTH_REDIRECT_URI");
    let parsedRedirectUri: URL;
    try {
      parsedRedirectUri = new URL(redirectUri);
    } catch {
      throw new Error("GOOGLE_OAUTH_REDIRECT_URI must be a valid URL");
    }
    if (
      !["http:", "https:"].includes(parsedRedirectUri.protocol) ||
      parsedRedirectUri.username ||
      parsedRedirectUri.password ||
      parsedRedirectUri.search ||
      parsedRedirectUri.hash ||
      (isProduction() && parsedRedirectUri.protocol !== "https:")
    ) {
      throw new Error(
        "GOOGLE_OAUTH_REDIRECT_URI must be an HTTP(S) callback URL without credentials, query, or fragment",
      );
    }
    validateGoogleCalendarEncryptionKey();
  }

  validateWebPushConfiguration();

  if (isProduction()) {
    required("MONGODB_URI");
    required("DB_NAME");
    required("SUPABASE_URL");
    required("SUPABASE_SERVICE_ROLE_KEY");
    required("API_PUBLIC_URL");
    for (const name of spaceByteCredentials) required(name);
    for (const name of smtpValues) required(name);
  }

  getAllowedOrigins();
  getTrustProxyHops();
};
