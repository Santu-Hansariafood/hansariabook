const objectIdPattern = /^[a-f\d]{24}$/i;
const idFieldPattern = /^(?:_id|id|ids|[A-Za-z][A-Za-z\d]*Ids?)$/;

export const findInvalidObjectIdReferences = (
  value: unknown,
  path = "",
): string[] => {
  if (!value || typeof value !== "object") return [];

  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      findInvalidObjectIdReferences(item, `${path}[${index}]`),
    );
  }

  return Object.entries(value).flatMap(([key, child]) => {
    const fieldPath = path ? `${path}.${key}` : key;
    if (idFieldPattern.test(key)) {
      if (child === undefined || child === null || child === "") return [];
      const values = Array.isArray(child) ? child : [child];
      return values.every(
        (item) => typeof item === "string" && objectIdPattern.test(item),
      )
        ? []
        : [fieldPath];
    }
    return findInvalidObjectIdReferences(child, fieldPath);
  });
};

export const validateObjectIdReferences = (req, _res, next) => {
  const invalidFields = [
    ...findInvalidObjectIdReferences(req.body),
    ...findInvalidObjectIdReferences(req.query, "query"),
  ];

  if (invalidFields.length > 0) {
    throw {
      statusCode: 400,
      message: `${invalidFields[0]} must be a valid record ID`,
    };
  }

  next();
};
