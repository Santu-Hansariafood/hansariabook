import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { attendanceService } from "../../services/attendanceService";
import { extractErrorMessage } from "../../utils/errorHandler";
import { shouldRecordLocation } from "../../utils/locationTracking";
import type {
  AttendanceLocationTrackingStatus,
  GeoLocation,
} from "../../types";

interface QueuedLocation {
  location: GeoLocation;
  capturedAt: string;
}

const MAX_QUEUED_LOCATIONS = 2_000;
const RETRY_DELAY_MS = 15_000;
const STATUS_REFRESH_MS = 30_000;

const AttendanceLocationTracker = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [activeShift, setActiveShift] = useState(false);
  const [trackingError, setTrackingError] = useState("");

  useEffect(() => {
    if (user?.role !== "employee" || !user.employeeId) {
      setActiveShift(false);
      setTrackingError("");
      return;
    }

    let isCurrent = true;
    let watchId: number | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let statusTimer: ReturnType<typeof setInterval> | null = null;
    let sending = false;
    let permissionDenied = false;
    let currentShiftKey = "";
    let lastObservedLocation: GeoLocation | null = null;
    let lastObservedAt = 0;
    let lastNotifiedError = "";
    const queuedLocations: QueuedLocation[] = [];

    const notifyError = (message: string) => {
      if (!isCurrent) return;
      setTrackingError(message);
      if (lastNotifiedError !== message) {
        lastNotifiedError = message;
        showToast(message, "error");
      }
    };

    const clearWatch = () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
      watchId = null;
    };

    const stopTracking = () => {
      clearWatch();
      currentShiftKey = "";
      lastObservedLocation = null;
      lastObservedAt = 0;
      queuedLocations.length = 0;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      setActiveShift(false);
      setTrackingError("");
      lastNotifiedError = "";
    };

    let refreshStatus: () => Promise<void>;
    let flushQueue: () => Promise<void>;

    const processPosition = (position: GeolocationPosition) => {
      const location: GeoLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      const now = Date.now();
      if (
        !shouldRecordLocation(
          lastObservedLocation,
          lastObservedAt,
          location,
          now,
        )
      ) {
        return;
      }
      if (queuedLocations.length >= MAX_QUEUED_LOCATIONS) {
        notifyError(
          "Location updates could not be uploaded. Check your connection before continuing.",
        );
        return;
      }

      lastObservedLocation = location;
      lastObservedAt = now;
      queuedLocations.push({
        location,
        capturedAt: new Date(position.timestamp || now).toISOString(),
      });
      void flushQueue();
    };

    const startTracking = (status: AttendanceLocationTrackingStatus) => {
      if (!status.active || !status.punchInTime) {
        stopTracking();
        return;
      }
      setActiveShift(true);
      if (!navigator.geolocation) {
        notifyError("Location services are unavailable on this device.");
        return;
      }

      const shiftKey = new Date(status.punchInTime).toISOString();
      if (currentShiftKey !== shiftKey) {
        clearWatch();
        currentShiftKey = shiftKey;
        queuedLocations.length = 0;
        lastObservedLocation = status.punchInLocation ?? null;
        lastObservedAt = new Date(status.punchInTime).getTime();
      }
      if (watchId !== null || permissionDenied) return;

      watchId = navigator.geolocation.watchPosition(
        processPosition,
        (locationError) => {
          if (locationError.code === locationError.PERMISSION_DENIED) {
            permissionDenied = true;
            clearWatch();
            notifyError(
              "GPS permission was denied. Allow location access and return to the app to resume movement updates.",
            );
            return;
          }
          notifyError(
            "Unable to update your location. Check device location services and your internet connection.",
          );
        },
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
      );
    };

    flushQueue = async () => {
      if (
        !isCurrent ||
        sending ||
        retryTimer ||
        queuedLocations.length === 0
      ) {
        return;
      }
      sending = true;
      const next = queuedLocations[0];
      try {
        await attendanceService.recordLocationUpdate(
          next.location,
          next.capturedAt,
        );
        queuedLocations.shift();
        if (isCurrent) {
          setTrackingError("");
          lastNotifiedError = "";
        }
      } catch (error) {
        const statusCode = (
          error as { response?: { status?: number } }
        )?.response?.status;
        if (statusCode === 409) {
          stopTracking();
          return;
        }
        notifyError(
          `Unable to save a location update: ${extractErrorMessage(error)}`,
        );
        retryTimer = setTimeout(() => {
          retryTimer = null;
          void flushQueue();
        }, RETRY_DELAY_MS);
      } finally {
        sending = false;
        if (queuedLocations.length > 0 && !retryTimer && isCurrent) {
          void flushQueue();
        }
      }
    };

    refreshStatus = async () => {
      try {
        const status = await attendanceService.getLocationTrackingStatus();
        if (!isCurrent) return;
        if (!status.active) {
          stopTracking();
          return;
        }
        startTracking(status);
      } catch (error) {
        notifyError(
          `Unable to check location tracking status: ${extractErrorMessage(error)}`,
        );
      }
    };

    const onAttendanceRecordUpdated = () => {
      void refreshStatus();
    };
    const onOnline = () => {
      void flushQueue();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        permissionDenied = false;
        void refreshStatus();
      }
    };

    window.addEventListener(
      "attendance:record-updated",
      onAttendanceRecordUpdated,
    );
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibilityChange);
    void refreshStatus();
    statusTimer = setInterval(() => void refreshStatus(), STATUS_REFRESH_MS);

    return () => {
      isCurrent = false;
      clearWatch();
      if (retryTimer) clearTimeout(retryTimer);
      if (statusTimer) clearInterval(statusTimer);
      window.removeEventListener(
        "attendance:record-updated",
        onAttendanceRecordUpdated,
      );
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [showToast, user?.employeeId, user?.role]);

  if (!activeShift) return null;

  return (
    <div
      className={`flex items-center gap-2 px-4 py-2 text-sm sm:px-6 lg:px-8 ${
        trackingError
          ? "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
      }`}
      role={trackingError ? "alert" : "status"}
    >
      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {trackingError ||
          "GPS movement tracking is active while this app remains open."}
      </span>
    </div>
  );
};

export default AttendanceLocationTracker;
