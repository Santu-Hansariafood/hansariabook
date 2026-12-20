export const buildAttendanceRoutePoints = (record) => {
  const hasLocationConsent = Boolean(
    record?.locationTrackingConsentAt ||
      record?.locationTrackingConsentRevokedAt,
  );
  if (!record || !hasLocationConsent) return [];

  const consentRevokedAt = record.locationTrackingConsentRevokedAt
    ? new Date(record.locationTrackingConsentRevokedAt)
    : null;
  const routePoints = [];
  const addRoutePoint = (location, timestamp, source, recordedAt = timestamp) => {
    const lat = location?.lat;
    const lng = location?.lng;
    const capturedAt = new Date(timestamp);
    const receivedAt = new Date(recordedAt);
    if (
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180 ||
      Number.isNaN(capturedAt.getTime()) ||
      Number.isNaN(receivedAt.getTime()) ||
      (consentRevokedAt &&
        (capturedAt > consentRevokedAt || receivedAt > consentRevokedAt))
    ) {
      return;
    }
    routePoints.push({
      lat,
      lng,
      ...(Number.isFinite(location.accuracy) && {
        accuracy: location.accuracy,
      }),
      capturedAt: capturedAt.toISOString(),
      recordedAt: receivedAt.toISOString(),
      source,
    });
  };

  if (record.punchInTime && record.punchInLocation) {
    addRoutePoint(record.punchInLocation, record.punchInTime, "punch-in");
  }
  for (const update of record.locationUpdates ?? []) {
    const timestamp = update.capturedAt ?? update.recordedAt;
    addRoutePoint(update, timestamp, "tracking", update.recordedAt);
  }
  if (record.punchOutTime && record.punchOutLocation) {
    addRoutePoint(record.punchOutLocation, record.punchOutTime, "punch-out");
  }
  routePoints.sort(
    (first, second) =>
      new Date(first.capturedAt).getTime() -
      new Date(second.capturedAt).getTime(),
  );
  return routePoints;
};
