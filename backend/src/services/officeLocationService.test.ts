import assert from "node:assert/strict";
import test from "node:test";
import OfficeLocation from "../models/OfficeLocation";
import { assertOfficeGeofence } from "./officeLocationService";

test("punch-in remains unrestricted until an office location is configured", async (t) => {
  t.mock.method(OfficeLocation, "findOne", () => ({
    lean: async () => null,
  }));

  await assert.doesNotReject(() =>
    assertOfficeGeofence("tenant-id", undefined),
  );
});

test("punch-in is accepted inside and rejected outside the 500-meter office radius", async (t) => {
  t.mock.method(OfficeLocation, "findOne", () => ({
    lean: async () => ({ lat: 0, lng: 0 }),
  }));

  await assert.doesNotReject(() =>
    assertOfficeGeofence("tenant-id", { lat: 0, lng: 0.00449 }),
  );
  await assert.rejects(
    assertOfficeGeofence("tenant-id", { lat: 0, lng: 0.00451 }),
    (error: { statusCode?: number }) => error.statusCode === 403,
  );
});

test("configured office location requires valid punch-in GPS coordinates", async (t) => {
  t.mock.method(OfficeLocation, "findOne", () => ({
    lean: async () => ({ lat: 0, lng: 0 }),
  }));

  await assert.rejects(
    assertOfficeGeofence("tenant-id", undefined),
    (error: { statusCode?: number }) => error.statusCode === 400,
  );
});
