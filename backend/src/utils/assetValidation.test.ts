import assert from "node:assert/strict";
import test from "node:test";
import {
  readAssetName,
  readAssetRequestInput,
  readAssetStockInput,
  readAssetUpdateInput,
} from "./assetValidation";

const throwsWithMessage = (operation: () => unknown, message: string) =>
  assert.throws(operation, (error: { message?: string }) =>
    error.message?.includes(message),
  );

test("validates stock name, category, and positive quantity", () => {
  assert.deepEqual(
    readAssetStockInput({
      assetName: " Laptop ",
      category: " Electronics ",
      quantity: "3",
    }),
    { assetName: "Laptop", category: "Electronics", quantity: 3 },
  );
  throwsWithMessage(
    () => readAssetStockInput({ assetName: "Laptop", category: "IT", quantity: 0 }),
    "Quantity must be a whole number",
  );
  throwsWithMessage(
    () => readAssetStockInput({ assetName: "Laptop", category: "IT", quantity: 501 }),
    "Quantity must be a whole number",
  );
});

test("validates asset updates and refreshes the normalized asset key", () => {
  assert.deepEqual(
    readAssetUpdateInput({ assetName: " Laptop Pro ", category: " IT " }),
    {
      assetName: "Laptop Pro",
      assetKey: "laptop pro",
      category: "IT",
    },
  );
  throwsWithMessage(
    () => readAssetUpdateInput({ assetName: "Laptop", category: "" }),
    "Asset category is required",
  );
});

test("requires a selected assigned item for replacement requests", () => {
  assert.deepEqual(
    readAssetRequestInput({
      requestType: "REPLACEMENT",
      assetName: "Laptop",
      category: "IT",
      existingAssetId: "asset-id",
      reason: " Battery is failing ",
    }),
    {
      requestType: "REPLACEMENT",
      assetName: "Laptop",
      category: "IT",
      existingAssetId: "asset-id",
      reason: "Battery is failing",
    },
  );
  throwsWithMessage(
    () =>
      readAssetRequestInput({
        requestType: "REPLACEMENT",
        assetName: "Laptop",
        category: "IT",
      }),
    "Select the assigned asset",
  );
});

test("rejects empty or overlong asset names", () => {
  throwsWithMessage(() => readAssetName("  "), "Asset name is required");
  throwsWithMessage(() => readAssetName("a".repeat(121)), "120 characters");
});
