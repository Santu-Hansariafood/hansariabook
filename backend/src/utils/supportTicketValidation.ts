const readObject = (value: unknown) =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};

export const readSupportTicketInput = (value: unknown) => {
  const body = readObject(value);
  const issueType: "COMPUTER_SYSTEM" | "PRINTER" | null =
    body.issueType === "COMPUTER_SYSTEM"
      ? "COMPUTER_SYSTEM"
      : body.issueType === "PRINTER"
        ? "PRINTER"
        : null;
  if (!issueType) {
    throw {
      statusCode: 400,
      message: "Issue type must be COMPUTER_SYSTEM or PRINTER",
    };
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (title.length < 4 || title.length > 120) {
    throw {
      statusCode: 400,
      message: "Issue title must be between 4 and 120 characters",
    };
  }
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  if (description.length < 10 || description.length > 3000) {
    throw {
      statusCode: 400,
      message: "Issue details must be between 10 and 3000 characters",
    };
  }

  const assetId = typeof body.assetId === "string" ? body.assetId : "";
  return { issueType, title, description, assetId };
};

export const readSupportTicketStatus = (value: unknown) => {
  if (
    value === "OPEN" ||
    value === "IN_PROGRESS" ||
    value === "RESOLVED" ||
    value === "CLOSED"
  ) {
    return value;
  }
  throw {
    statusCode: 400,
    message: "Status must be OPEN, IN_PROGRESS, RESOLVED, or CLOSED",
  };
};
