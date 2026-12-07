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
      modelNumber: " X1 ",
      companyName: " Acme ",
      category: " Electronics ",
      quantity: "3",
      imeiNumbers: ["1001", "1002", "1003"],
    }),
    {
      assetName: "Laptop",
      modelNumber: "X1",
      companyName: "Acme",
      category: "Electronics",
      imeiNumbers: ["1001", "1002", "1003"],
      quantity: 3,
    },
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "IT",
        quantity: 0,
        imeiNumbers: [],
      }),
    "Quantity must be a whole number",
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "IT",
        quantity: 501,
        imeiNumbers: [],
      }),
    "Quantity must be a whole number",
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "IT",
        quantity: 2,
        imeiNumbers: ["1001"],
      }),
    "one IMEI number for each stock unit",
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "IT",
        quantity: 2,
        imeiNumbers: ["1001", "1001"],
      }),
    "unique IMEI number",
  );
});

test("requires model, company, and a distinct IMEI for each stock unit", () => {
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        category: "IT",
        quantity: 1,
        imeiNumbers: ["1001"],
      }),
    "Model number is required",
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        category: "IT",
        quantity: 1,
        imeiNumbers: ["1001"],
      }),
    "Company name is required",
  );
  throwsWithMessage(
    () =>
      readAssetStockInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "IT",
        quantity: 1,
        imeiNumbers: [],
      }),
    "one IMEI number for each stock unit",
  );
});

test("validates asset updates and refreshes the normalized asset key", () => {
  assert.deepEqual(
    readAssetUpdateInput({
      assetName: " Laptop Pro ",
      modelNumber: " X1 ",
      companyName: " Acme ",
      category: " IT ",
      imeiNumber: " 1001 ",
    }),
    {
      assetName: "Laptop Pro",
      assetKey: "laptop pro",
      modelNumber: "X1",
      companyName: "Acme",
      category: "IT",
      imeiNumber: "1001",
    },
  );
  throwsWithMessage(
    () =>
      readAssetUpdateInput({
        assetName: "Laptop",
        modelNumber: "X1",
        companyName: "Acme",
        category: "",
        imeiNumber: "1001",
      }),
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
