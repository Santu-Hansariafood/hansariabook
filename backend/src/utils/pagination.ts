const readPositiveInteger = (
  value: unknown,
  name: string,
  fallback: number,
) => {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    throw { statusCode: 400, message: `${name} must be a positive integer` };
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw { statusCode: 400, message: `${name} must be a safe integer` };
  }
  return parsed;
};

export const readPagination = (query: Record<string, unknown>) => {
  const page = readPositiveInteger(query.page, "page", 1);
  const limit = readPositiveInteger(query.limit, "limit", 20);
  if ((page - 1) * limit > 100000) {
    throw {
      statusCode: 400,
      message:
        "Requested page is too far ahead; narrow the filters or use an export",
    };
  }
  return { page, limit, offset: (page - 1) * limit };
};
