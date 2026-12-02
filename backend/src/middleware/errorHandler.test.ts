import assert from "node:assert/strict";
import test from "node:test";
import type { NextFunction, Request, Response } from "express";
import { errorHandler } from "./errorHandler";

const callErrorHandler = (error: Error) => {
  let responseStatus = 0;
  let responseBody: unknown;
  const headers: Record<string, string> = {};
  const response = {
    headersSent: false,
    locals: { requestId: "request-123" },
    setHeader: (name: string, value: string) => {
      headers[name] = value;
      return response;
    },
    status: (status: number) => {
      responseStatus = status;
      return response;
    },
    json: (body: unknown) => {
      responseBody = body;
      return response;
    },
  };
  const request = { method: "POST", path: "/api/employees" };

  errorHandler(
    error,
    request as Request,
    response as unknown as Response,
    (() => undefined) as NextFunction,
  );

  return { responseStatus, responseBody, headers };
};

test("returns a retryable service-unavailable response for MongoDB outages", () => {
  const error = new Error("MongoDB server selection timed out");
  error.name = "MongooseServerSelectionError";

  const result = callErrorHandler(error);

  assert.equal(result.responseStatus, 503);
  assert.equal(result.headers["Retry-After"], "5");
  assert.deepEqual(result.responseBody, {
    success: false,
    message: "Database is temporarily unavailable. Please retry shortly.",
    statusCode: 503,
    requestId: "request-123",
  });
});

test("returns a retryable service-unavailable response when the MongoDB pool is saturated", () => {
  const error = new Error("Timed out while waiting for a MongoDB connection");
  error.name = "MongoWaitQueueTimeoutError";

  const result = callErrorHandler(error);

  assert.equal(result.responseStatus, 503);
  assert.equal(result.headers["Retry-After"], "5");
  assert.deepEqual(result.responseBody, {
    success: false,
    message: "Database is temporarily unavailable. Please retry shortly.",
    statusCode: 503,
    requestId: "request-123",
  });
});

test("preserves client validation errors while handling database outages", () => {
  const error = Object.assign(new Error("Employee name is required"), {
    statusCode: 400,
  });

  const result = callErrorHandler(error);

  assert.equal(result.responseStatus, 400);
  assert.equal(result.headers["Retry-After"], undefined);
  assert.deepEqual(result.responseBody, {
    success: false,
    message: "Employee name is required",
    statusCode: 400,
    requestId: "request-123",
  });
});
