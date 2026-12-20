import assert from "node:assert/strict";
import test from "node:test";
import {
  assertOfficeLocationCoordinates,
  getDistanceInMeters,
  OFFICE_GEOFENCE_RADIUS_METERS,
  readGeoLocation,
} from "./officeLocationRules";

test("office geofence radius is 500 meters", () => {
  assert.equal(OFFICE_GEOFENCE_RADIUS_METERS, 500);
});

test("distance uses meter-scale great-circle calculations", () => {
  const metersPerLongitudeDegreeAtEquator = 111_195;
  const office = { lat: 0, lng: 0 };
  const inside = { lat: 0, lng: 499 / metersPerLongitudeDegreeAtEquator };
  const outside = { lat: 0, lng: 501 / metersPerLongitudeDegreeAtEquator };

  assert.ok(getDistanceInMeters(office, inside) < OFFICE_GEOFENCE_RADIUS_METERS);
  assert.ok(getDistanceInMeters(office, outside) > OFFICE_GEOFENCE_RADIUS_METERS);
  assert.deepEqual(readGeoLocation({ lat: 0, lng: 0 }), { lat: 0, lng: 0 });
});

test("office coordinates outside geographic bounds are rejected", () => {
  assert.throws(
    () => assertOfficeLocationCoordinates({ lat: 91, lng: 0 }),
    (error: { statusCode?: number }) => error.statusCode === 400,
  );
});
