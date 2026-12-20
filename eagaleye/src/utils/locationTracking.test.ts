import { describe, expect, it } from "vitest";
import {
  calculateTravelDistance,
  getDistanceInMeters,
  shouldRecordLocation,
} from "./locationTracking";

describe("getDistanceInMeters", () => {
  it("calculates proximity in meters", () => {
    expect(getDistanceInMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
    expect(
      getDistanceInMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0.0045 }),
    ).toBeGreaterThan(499);
    expect(
      getDistanceInMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 0.0045 }),
    ).toBeLessThan(501);
  });
});

describe("calculateTravelDistance", () => {
  it("adds each measured leg of the route", () => {
    expect(calculateTravelDistance([])).toBe(0);
    expect(calculateTravelDistance([{ lat: 0, lng: 0 }])).toBe(0);
    expect(
      calculateTravelDistance([
        { lat: 0, lng: 0 },
        { lat: 0, lng: 0.001 },
        { lat: 0, lng: 0.002 },
      ]),
    ).toBeGreaterThan(220);
  });
});

describe("shouldRecordLocation", () => {
  it("records the first location and meaningful movement", () => {
    expect(shouldRecordLocation(null, 0, { lat: 0, lng: 0 }, 1)).toBe(true);
    expect(
      shouldRecordLocation(
        { lat: 0, lng: 0 },
        0,
        { lat: 0, lng: 0.0003 },
        1_000,
      ),
    ).toBe(true);
  });

  it("does not record small GPS drift until the interval elapses", () => {
    expect(
      shouldRecordLocation(
        { lat: 0, lng: 0 },
        0,
        { lat: 0, lng: 0.00005 },
        30_000,
      ),
    ).toBe(false);
    expect(
      shouldRecordLocation(
        { lat: 0, lng: 0 },
        0,
        { lat: 0, lng: 0.00005 },
        60_000,
      ),
    ).toBe(true);
  });
});
