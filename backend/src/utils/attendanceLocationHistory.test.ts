import assert from "node:assert/strict";
import test from "node:test";
import { buildAttendanceRoutePoints } from "./attendanceLocationHistory";

test("builds a chronologically ordered route only for consented attendance", () => {
  const points = buildAttendanceRoutePoints({
    locationTrackingConsentAt: new Date("2026-12-20T03:00:00.000Z"),
    punchInTime: new Date("2026-12-20T03:00:00.000Z"),
    punchInLocation: { lat: 22.5, lng: 88.3 },
    locationUpdates: [
      {
        lat: 22.6,
        lng: 88.4,
        capturedAt: new Date("2026-12-20T04:00:00.000Z"),
        recordedAt: new Date("2026-12-20T04:00:01.000Z"),
      },
    ],
    punchOutTime: new Date("2026-12-20T05:00:00.000Z"),
    punchOutLocation: { lat: 22.7, lng: 88.5 },
  });

  assert.deepEqual(
    points.map((point) => point.source),
    ["punch-in", "tracking", "punch-out"],
  );
});

test("does not return routes when location tracking was not consented to", () => {
  assert.deepEqual(
    buildAttendanceRoutePoints({
      locationUpdates: [
        {
          lat: 22.5,
          lng: 88.3,
          capturedAt: new Date("2026-12-20T04:00:00.000Z"),
        },
      ],
    }),
    [],
  );
});

test("excludes points captured or received after consent is withdrawn", () => {
  const points = buildAttendanceRoutePoints({
    locationTrackingConsentAt: new Date("2026-12-20T03:00:00.000Z"),
    locationTrackingConsentRevokedAt: new Date("2026-12-20T04:00:00.000Z"),
    locationUpdates: [
      {
        lat: 22.5,
        lng: 88.3,
        capturedAt: new Date("2026-12-20T03:59:00.000Z"),
        recordedAt: new Date("2026-12-20T03:59:30.000Z"),
      },
      {
        lat: 22.6,
        lng: 88.4,
        capturedAt: new Date("2026-12-20T04:00:01.000Z"),
        recordedAt: new Date("2026-12-20T04:00:02.000Z"),
      },
      {
        lat: 22.7,
        lng: 88.5,
        capturedAt: new Date("2026-12-20T03:59:00.000Z"),
        recordedAt: new Date("2026-12-20T04:00:02.000Z"),
      },
    ],
  });

  assert.equal(points.length, 1);
  assert.equal(points[0].lat, 22.5);
});
