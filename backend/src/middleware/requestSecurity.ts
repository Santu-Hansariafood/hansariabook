import { randomUUID } from "node:crypto";
import { getAllowedOrigins } from "../config/environment";

export const assignRequestId = (_req, res, next) => {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
};

const rejectUnsafeKeys = (root: unknown) => {
  const stack: Array<{ value: unknown; depth: number }> = [
    { value: root, depth: 0 },
  ];
  let visited = 0;
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (!current.value || typeof current.value !== "object") continue;
    if (current.depth > 20 || visited > 10000) {
      throw {
        statusCode: 400,
        message: "Request data is too deeply nested or complex",
      };
    }
    visited += 1;
    for (const [key, value] of Object.entries(current.value)) {
      if (
        key.startsWith("$") ||
        key.includes(".") ||
        ["__proto__", "constructor", "prototype"].includes(key)
      ) {
        throw {
          statusCode: 400,
          message: "Request contains an invalid field name",
        };
      }
      stack.push({ value, depth: current.depth + 1 });
    }
  }
};

export const validateRequestKeys = (req, _res, next) => {
  if (req.body === undefined) req.body = {};
  if (
    req.body === null ||
    typeof req.body !== "object" ||
    Array.isArray(req.body)
  ) {
    throw { statusCode: 400, message: "Request body must be a JSON object" };
  }
  rejectUnsafeKeys(req.body);
  rejectUnsafeKeys(req.query);
  next();
};

export const validateCookieRequestOrigin = (req, _res, next) => {
  const origin = req.get("origin");
  if (origin && !getAllowedOrigins().includes(origin)) {
    throw {
      statusCode: 403,
      message: "This origin is not allowed to manage the login session",
    };
  }
  next();
};
