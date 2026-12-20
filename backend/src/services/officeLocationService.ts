import OfficeLocation from "../models/OfficeLocation";
import {
  getDistanceInMeters,
  OFFICE_GEOFENCE_RADIUS_METERS,
  readGeoLocation,
} from "../utils/officeLocationRules";

export const assertOfficeGeofence = async (tenantId, suppliedLocation) => {
  const officeLocation = await OfficeLocation.findOne({ tenantId }).lean();
  if (!officeLocation) return;

  const location = readGeoLocation(suppliedLocation);
  if (
    getDistanceInMeters(officeLocation, location) >
    OFFICE_GEOFENCE_RADIUS_METERS
  ) {
    throw {
      statusCode: 403,
      message: `Punch in is only allowed within ${OFFICE_GEOFENCE_RADIUS_METERS} meters of the office location.`,
    };
  }
};
