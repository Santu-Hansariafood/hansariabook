import type { GeoLocation } from "../types";

export const LOCATION_TRACKING_MIN_DISTANCE_METERS = 25;
export const LOCATION_TRACKING_MAX_INTERVAL_MS = 60_000;

export const getDistanceInMeters = (
  first: GeoLocation,
  second: GeoLocation,
) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(second.lat - first.lat);
  const longitudeDelta = toRadians(second.lng - first.lng);
  const rawHaversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.lat)) *
      Math.cos(toRadians(second.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const haversine = Math.min(1, Math.max(0, rawHaversine));
  return (
    6_371_000 *
    2 *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
};

export const calculateTravelDistance = (
  points: readonly GeoLocation[],
) =>
  points.slice(1).reduce(
    (distance, point, index) =>
      distance + getDistanceInMeters(points[index], point),
    0,
  );

export const shouldRecordLocation = (
  previous: GeoLocation | null,
  previousAt: number,
  next: GeoLocation,
  now: number,
) => {
  if (!previous) return true;
  if (now - previousAt >= LOCATION_TRACKING_MAX_INTERVAL_MS) return true;

  return (
    getDistanceInMeters(previous, next) >= LOCATION_TRACKING_MIN_DISTANCE_METERS
  );
};
