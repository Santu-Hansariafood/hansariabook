export const normalizePolicyPoints = (value: unknown) => {
  if (typeof value !== "string") {
    throw { statusCode: 400, message: "Enter the office policy overview" };
  }
  const points = value
    .split(/\r?\n/)
    .map((point) => point.trim().replace(/^(?:[-*]\s+|\d+[.)]\s+)/, "").trim())
    .filter(Boolean);
  if (!points.length) {
    throw {
      statusCode: 400,
      message: "Enter at least one office policy overview point",
    };
  }
  if (
    points.length > 100 ||
    points.some((point) => point.length > 500) ||
    points.join("\n").length > 10000
  ) {
    throw {
      statusCode: 400,
      message:
        "Office policy must contain at most 100 points, with no point over 500 characters",
    };
  }
  return points.join("\n");
};

export const validateOfficePolicyPdf = (file: {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}) => {
  const header = file.buffer.subarray(0, 1024).toString("latin1");
  if (
    file.mimetype !== "application/pdf" ||
    !header.includes("%PDF-") ||
    file.buffer.length === 0
  ) {
    throw { statusCode: 400, message: "Upload a valid PDF office policy" };
  }
  const filename = file.originalname
    .replace(/[\\/]/g, "_")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .trim()
    .slice(-120);
  return {
    filename: filename.toLowerCase().endsWith(".pdf")
      ? filename
      : `${filename || "office-policy"}.pdf`,
    size: file.buffer.length,
  };
};
