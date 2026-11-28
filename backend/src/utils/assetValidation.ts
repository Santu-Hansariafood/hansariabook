const readObject = (value: unknown) =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};

export const readAssetName = (value: unknown) => {
  const assetName = typeof value === "string" ? value.trim() : "";
  if (!assetName || assetName.length > 120) {
    throw {
      statusCode: 400,
      message: "Asset name is required and must be 120 characters or fewer",
    };
  }
  return assetName;
};

export const readAssetStockInput = (value: unknown) => {
  const body = readObject(value);
  const assetName = readAssetName(body.assetName);
  const category =
    typeof body.category === "string" ? body.category.trim() : "";
  const quantity = Number(body.quantity);

  if (!category || category.length > 80) {
    throw {
      statusCode: 400,
      message: "Asset category is required and must be 80 characters or fewer",
    };
  }
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 500) {
    throw {
      statusCode: 400,
      message: "Quantity must be a whole number between 1 and 500",
    };
  }
  return { assetName, category, quantity };
};

export const readAssetUpdateInput = (value: unknown) => {
  const body = readObject(value);
  const assetName = readAssetName(body.assetName);
  const category =
    typeof body.category === "string" ? body.category.trim() : "";
  if (!category || category.length > 80) {
    throw {
      statusCode: 400,
      message: "Asset category is required and must be 80 characters or fewer",
    };
  }
  return { assetName, assetKey: assetName.toLocaleLowerCase("en"), category };
};

export const readAssetRequestInput = (value: unknown) => {
  const body = readObject(value);
  const requestType: "NEW" | "REPLACEMENT" | null =
    body.requestType === "NEW"
      ? "NEW"
      : body.requestType === "REPLACEMENT"
        ? "REPLACEMENT"
        : null;
  if (!requestType) {
    throw {
      statusCode: 400,
      message: "Request type must be NEW or REPLACEMENT",
    };
  }
  const assetName = readAssetName(body.assetName);
  const category =
    typeof body.category === "string" ? body.category.trim() : "";
  if (!category || category.length > 80) {
    throw {
      statusCode: 400,
      message: "Select a valid asset category",
    };
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length > 1000) {
    throw {
      statusCode: 400,
      message: "Reason must be 1000 characters or fewer",
    };
  }
  const existingAssetId =
    typeof body.existingAssetId === "string" ? body.existingAssetId : "";
  if (requestType === "REPLACEMENT" && !existingAssetId) {
    throw {
      statusCode: 400,
      message: "Select the assigned asset that needs replacement",
    };
  }
  return { requestType, assetName, category, reason, existingAssetId };
};
