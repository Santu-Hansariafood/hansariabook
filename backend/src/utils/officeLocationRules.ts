export const OFFICE_GEOFENCE_RADIUS_METERS = 500;

export const readGeoLocation = (value) => {
  let location = value;
  if (typeof location === "string") {
    try {
      location = JSON.parse(location);
    } catch {
      throw { statusCode: 400, message: "A valid GPS location is required" };
    }
  }
  if (
    !location ||
    typeof location !== "object" ||
    !Number.isFinite(location.lat) ||
    !Number.isFinite(location.lng) ||
    location.lat < -90 ||
    location.lat > 90 ||
    location.lng < -180 ||
    location.lng > 180
  ) {
    throw { statusCode: 400, message: "A valid GPS location is required" };
  }
  if (
    location.accuracy !== undefined &&
    (!Number.isFinite(location.accuracy) || location.accuracy < 0)
  ) {
    throw {
      statusCode: 400,
      message: "GPS accuracy must be a non-negative number",
    };
  }
  return {
    lat: location.lat,
    lng: location.lng,
    ...(location.accuracy !== undefined && { accuracy: location.accuracy }),
  };
};

export const getDistanceInMeters = (
  first: { lat: number; lng: number },
  second: { lat: number; lng: number },
) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = toRadians(second.lat - first.lat);
  const longitudeDifference = toRadians(second.lng - first.lng);
  const rawHaversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(toRadians(first.lat)) *
      Math.cos(toRadians(second.lat)) *
      Math.sin(longitudeDifference / 2) ** 2;
  const haversine = Math.min(1, Math.max(0, rawHaversine));
  return (
    6_371_000 *
    2 *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
};

export const assertOfficeLocationCoordinates = (location) => {
  if (
    !location ||
    !Number.isFinite(location.lat) ||
    location.lat < -90 ||
    location.lat > 90 ||
    !Number.isFinite(location.lng) ||
    location.lng < -180 ||
    location.lng > 180
  ) {
    throw {
      statusCode: 400,
      message: "Enter valid office latitude and longitude coordinates",
    };
  }
  return { lat: location.lat, lng: location.lng };
};
