import type { ErrorRequestHandler } from "express";

const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  const databaseUnavailable = [
    "MongooseServerSelectionError",
    "MongoServerSelectionError",
    "MongoNetworkError",
    "MongoNetworkTimeoutError",
    "MongoPoolClearedError",
    "MongoWaitQueueTimeoutError",
    "MongoNotConnectedError",
    "MongoTopologyClosedError",
  ].includes(error?.name);
  let statusCode = Number(error?.statusCode || error?.status);
  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599)
    statusCode = 500;
  if (databaseUnavailable) statusCode = 503;
  if (error?.code === 11000) statusCode = 409;
  if (["ValidationError", "CastError", "StrictModeError"].includes(error?.name))
    statusCode = 400;
  if (["VersionError", "ParallelSaveError"].includes(error?.name))
    statusCode = 409;
  if (error?.code === "LIMIT_FILE_SIZE") statusCode = 413;
  if (error?.code === "LIMIT_UNEXPECTED_FILE") statusCode = 400;
  if (error?.type === "entity.parse.failed") statusCode = 400;

  const requestId = res.locals.requestId;
  const message =
    databaseUnavailable
      ? "Database is temporarily unavailable. Please retry shortly."
      : statusCode >= 500
      ? "Internal server error"
      : error?.type === "entity.parse.failed"
        ? "Request body contains invalid JSON"
        : error?.code === 11000
          ? "A record with the supplied unique value already exists"
          : error?.message || "The request could not be completed";
  const validationErrors =
    error?.name === "ValidationError"
      ? Object.values(
          (error.errors as Record<
            string,
            { path?: string; message?: string }
          >) || {},
        ).map((item) => ({
          field: item.path,
          message: item.message,
        }))
      : undefined;

  if (statusCode >= 500) {
    console.error("API request failed", {
      requestId,
      method: req.method,
      path: req.path,
      statusCode,
      errorName: error?.name,
      errorCode: error?.code,
      ...(process.env.NODE_ENV !== "production" && { stack: error?.stack }),
    });
  }

  if (databaseUnavailable) res.setHeader("Retry-After", "5");
  res.status(statusCode).json({
    success: false,
    message,
    statusCode,
    ...(typeof error?.apiCode === "string" && { code: error.apiCode }),
    ...(requestId && { requestId }),
    ...(validationErrors?.length && { errors: validationErrors }),
  });
};

export { errorHandler };
