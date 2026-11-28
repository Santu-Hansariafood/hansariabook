import type { GeoLocation } from "../types";

export const LOCATION_TRACKING_MIN_DISTANCE_METERS = 25;
export const LOCATION_TRACKING_MAX_INTERVAL_MS = 60_000;

export const shouldRecordLocation = (
  previous: GeoLocation | null,
  previousAt: number,
  next: GeoLocation,
  now: number,
) => {
  if (!previous) return true;
  if (now - previousAt >= LOCATION_TRACKING_MAX_INTERVAL_MS) return true;

  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(next.lat - previous.lat);
  const longitudeDelta = toRadians(next.lng - previous.lng);
  const latitude1 = toRadians(previous.lat);
  const latitude2 = toRadians(next.lat);
  const rawHaversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitude1) *
      Math.cos(latitude2) *
      Math.sin(longitudeDelta / 2) ** 2;
  const haversine = Math.min(1, Math.max(0, rawHaversine));
  const distanceMeters =
    6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));

  return distanceMeters >= LOCATION_TRACKING_MIN_DISTANCE_METERS;
};
