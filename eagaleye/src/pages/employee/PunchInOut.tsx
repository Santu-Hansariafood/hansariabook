import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock3,
  ShieldCheck,
} from "lucide-react";
import Button from "../../components/ui/Button";
import { useToast } from "../../context/ToastContext";
import { attendanceService } from "../../services/attendanceService";
import { employeeService } from "../../services/employeeService";
import { captureFaceSnapshot } from "../../utils/faceRecognition";
import { extractErrorMessage } from "../../utils/errorHandler";
import { getDistanceInMeters } from "../../utils/locationTracking";
import { useVisibleInterval } from "../../hooks/useVisibleInterval";
import type {
  AttendanceMode,
  AttendanceRecord,
  GeoLocation,
  TodayAttendanceData,
} from "../../types";

const getAttendanceSignature = (record: AttendanceRecord | null) =>
  record
    ? [
        record._id,
        record.punchInTime,
        record.punchOutTime,
        record.status,
        record.locationTrackingConsentAt,
        record.attendanceLocked,
      ].join("|")
    : null;

const getCurrentLocation = (): Promise<GeoLocation> =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location services are unavailable on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
        }),
      (locationError) =>
        reject(
          new Error(
            locationError.code === locationError.PERMISSION_DENIED
              ? "Location permission was denied. Allow location access to check your distance from the office."
              : "Unable to get your current location. Check device location services and try again.",
          ),
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  });

interface PunchInOutProps {
  employeeId: string;
  allowFace?: boolean;
}

const PunchInOut = ({ employeeId, allowFace = true }: PunchInOutProps) => {
  const { showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanInProgressRef = useRef(false);
  const punchInProgressRef = useRef(false);
  const cameraStartInProgressRef = useRef(false);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const attendanceSignatureRef = useRef<string | null>(null);
  const attendanceRefreshInProgressRef = useRef(false);
  const officeLocationCheckInProgressRef = useRef(false);
  const [record, setRecord] = useState<AttendanceRecord | null>(null);
  const [isAttendanceLocked, setIsAttendanceLocked] = useState(false);
  const [nonWorkingDay, setNonWorkingDay] =
    useState<TodayAttendanceData["nonWorkingDay"]>(null);
  const [officeLocationRequired, setOfficeLocationRequired] = useState(false);
  const [officeLocationRadiusMeters, setOfficeLocationRadiusMeters] =
    useState(50);
  const [officeLocation, setOfficeLocation] =
    useState<TodayAttendanceData["officeLocation"]>(null);
  const officeLatitude = officeLocation?.lat;
  const officeLongitude = officeLocation?.lng;
  const [insideOfficeGeofence, setInsideOfficeGeofence] = useState<
    boolean | null
  >(null);
  const [isCheckingOfficeLocation, setIsCheckingOfficeLocation] =
    useState(false);
  const [officeLocationMessage, setOfficeLocationMessage] = useState("");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpeningCamera, setIsOpeningCamera] = useState(false);
  const [isPunching, setIsPunching] = useState(false);
  const [selfieConsent, setSelfieConsent] = useState(false);
  const [isUpdatingSelfieConsent, setIsUpdatingSelfieConsent] =
    useState(false);
  const [locationConsent, setLocationConsent] = useState(false);
  const [isUpdatingLocationConsent, setIsUpdatingLocationConsent] =
    useState(false);
  const [attendanceMode, setAttendanceMode] = useState<AttendanceMode | null>(
    null,
  );
  const [error, setError] = useState("");
  const [scanMessage, setScanMessage] = useState("");

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    scanInProgressRef.current = false;
  }, []);

  const refreshAttendance = useCallback(async () => {
    if (
      document.visibilityState !== "visible" ||
      attendanceRefreshInProgressRef.current ||
      punchInProgressRef.current
    ) {
      return;
    }
    attendanceRefreshInProgressRef.current = true;
    try {
      const attendance = await attendanceService.getTodayRecord(employeeId);
      const currentRecord = attendance.record;
      if (punchInProgressRef.current) return;
      setIsAttendanceLocked(attendance.attendanceLocked);
      setNonWorkingDay(attendance.nonWorkingDay);
      setOfficeLocationRequired(
        allowFace && attendance.officeLocationRequired,
      );
      setOfficeLocationRadiusMeters(attendance.officeLocationRadiusMeters);
      setOfficeLocation(attendance.officeLocation);
      const signature = getAttendanceSignature(currentRecord);
      const hasChanged = signature !== attendanceSignatureRef.current;
      attendanceSignatureRef.current = signature;
      setRecord(currentRecord);
      setLocationConsent(
        Boolean(currentRecord?.locationTrackingConsentAt),
      );
      if (hasChanged) {
        window.dispatchEvent(new Event("attendance:record-updated"));
      }
    } catch (refreshError) {
      setError(extractErrorMessage(refreshError));
    } finally {
      attendanceRefreshInProgressRef.current = false;
    }
  }, [allowFace, employeeId]);

  useVisibleInterval(() => {
    void refreshAttendance();
  }, 30_000);

  useEffect(() => {
    let isCurrent = true;
    const loadPunchData = async () => {
      setIsLoading(true);
      const [attendanceResult, employeeResult, selfieConsentResult] =
        await Promise.allSettled([
          attendanceService.getTodayRecord(employeeId),
          allowFace
            ? employeeService.getById(employeeId)
            : Promise.resolve(null),
          allowFace
            ? attendanceService.getSelfieConsent()
            : Promise.resolve(null),
        ]);
      if (!isCurrent) return;
      if (attendanceResult.status === "fulfilled") {
        const { record: currentRecord, attendanceLocked } =
          attendanceResult.value;
        setIsAttendanceLocked(attendanceLocked);
        setNonWorkingDay(attendanceResult.value.nonWorkingDay);
        setOfficeLocationRequired(
          allowFace && attendanceResult.value.officeLocationRequired,
        );
        setOfficeLocationRadiusMeters(
          attendanceResult.value.officeLocationRadiusMeters,
        );
        setOfficeLocation(attendanceResult.value.officeLocation);
        attendanceSignatureRef.current =
          getAttendanceSignature(currentRecord);
        setRecord(currentRecord);
        setLocationConsent(Boolean(currentRecord?.locationTrackingConsentAt));
      } else setError(extractErrorMessage(attendanceResult.reason));
      if (employeeResult.status === "fulfilled") {
        const employee = employeeResult.value;
        setAttendanceMode(employee?.attendanceMode ?? "FACE_ONLY");
      } else {
        setError(extractErrorMessage(employeeResult.reason));
      }
      if (selfieConsentResult.status === "fulfilled") {
        setSelfieConsent(Boolean(selfieConsentResult.value?.consented));
      } else {
        setError(extractErrorMessage(selfieConsentResult.reason));
      }
      setIsLoading(false);
    };
    void loadPunchData();
    return () => {
      isCurrent = false;
    };
  }, [allowFace, employeeId]);

  useEffect(() => {
    if (!videoRef.current || !cameraStream) return;
    videoRef.current.srcObject = cameraStream;
    void videoRef.current.play();
  }, [cameraStream]);

  useEffect(() => {
    setInsideOfficeGeofence(null);
    setOfficeLocationMessage("");
  }, [officeLocation?.lat, officeLocation?.lng]);

  useEffect(
    () => () => {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  useEffect(() => {
    if (isAttendanceLocked || nonWorkingDay) stopCamera();
  }, [isAttendanceLocked, nonWorkingDay, stopCamera]);

  const checkOfficeLocation = useCallback(async () => {
    if (officeLocationCheckInProgressRef.current) return false;
    officeLocationCheckInProgressRef.current = true;
    if (!officeLocation) {
      setInsideOfficeGeofence(false);
      setOfficeLocationMessage(
        "The office location is unavailable. Contact your administrator.",
      );
      officeLocationCheckInProgressRef.current = false;
      return false;
    }

    setIsCheckingOfficeLocation(true);
    setInsideOfficeGeofence(null);
    setOfficeLocationMessage("Checking your location...");
    try {
      const currentLocation = await getCurrentLocation();
      const distance = getDistanceInMeters(currentLocation, officeLocation);
      const isInside = distance <= officeLocationRadiusMeters;
      setInsideOfficeGeofence(isInside);
      setOfficeLocationMessage(
        isInside
          ? `You're within ${officeLocationRadiusMeters} meters of the office.`
          : "Please reach your office to punch in.",
      );
      return isInside;
    } catch (locationError) {
      setInsideOfficeGeofence(false);
      setOfficeLocationMessage(extractErrorMessage(locationError));
      return false;
    } finally {
      officeLocationCheckInProgressRef.current = false;
      setIsCheckingOfficeLocation(false);
    }
  }, [officeLocation, officeLocationRadiusMeters]);

  useEffect(() => {
    if (
      isLoading ||
      !officeLocationRequired ||
      record?.punchInTime ||
      record?.punchOutTime
    ) {
      return;
    }
    if (officeLatitude === undefined || officeLongitude === undefined) {
      setInsideOfficeGeofence(false);
      setOfficeLocationMessage(
        "The office location is unavailable. Contact your administrator.",
      );
      return;
    }
    if (!navigator.geolocation) {
      setInsideOfficeGeofence(false);
      setOfficeLocationMessage(
        "Location services are unavailable on this device.",
      );
      return;
    }

    let isCurrent = true;
    setIsCheckingOfficeLocation(true);
    setOfficeLocationMessage("Checking your location...");
    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!isCurrent) return;
        const distance = getDistanceInMeters(
          { lat: coords.latitude, lng: coords.longitude },
          { lat: officeLatitude, lng: officeLongitude },
        );
        const isInside = distance <= officeLocationRadiusMeters;
        setInsideOfficeGeofence(isInside);
        setOfficeLocationMessage(
          isInside
            ? `You're within ${officeLocationRadiusMeters} meters of the office.`
            : "Please reach your office to punch in.",
        );
        setIsCheckingOfficeLocation(false);
      },
      (locationError) => {
        if (!isCurrent) return;
        setInsideOfficeGeofence(false);
        setOfficeLocationMessage(
          locationError.code === locationError.PERMISSION_DENIED
            ? "Location permission was denied. Allow location access to check your distance from the office."
            : "Unable to get your current location. Check device location services and try again.",
        );
        setIsCheckingOfficeLocation(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
    return () => {
      isCurrent = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [
    isLoading,
    officeLatitude,
    officeLongitude,
    officeLocationRequired,
    officeLocationRadiusMeters,
    record?.punchInTime,
    record?.punchOutTime,
  ]);

  const performManualPunch = async () => {
    if (
      punchInProgressRef.current ||
      record?.punchOutTime ||
      isAttendanceLocked ||
      nonWorkingDay
    ) {
      return;
    }
    punchInProgressRef.current = true;
    setIsPunching(true);
    setError("");
    try {
      if (attendanceMode === "FACE_WITH_LOCATION" && !locationConsent) {
        throw new Error(
          "Confirm location collection before punching in or out.",
        );
      }
      const isPunchOut = Boolean(record?.punchInTime);
      const location =
        attendanceMode === "FACE_WITH_LOCATION" ||
        (!isPunchOut && officeLocationRequired)
          ? await getCurrentLocation()
          : undefined;
      const hasLocationConsent =
        attendanceMode === "FACE_WITH_LOCATION" && locationConsent;
      const nextRecord = record?.punchInTime
        ? await attendanceService.punchOut(
            employeeId,
            location,
            "manual",
            hasLocationConsent,
          )
        : await attendanceService.punchIn(
            employeeId,
            location,
            "manual",
            hasLocationConsent,
          );
      attendanceSignatureRef.current =
        getAttendanceSignature(nextRecord);
      setRecord(nextRecord);
      setIsAttendanceLocked(false);
      setLocationConsent(Boolean(nextRecord.locationTrackingConsentAt));
      window.dispatchEvent(new Event("attendance:record-updated"));
      setScanMessage("Manual attendance recorded.");
      showToast(
        nextRecord.punchOutTime ? "Punch out recorded." : "Punch in recorded.",
        "success",
      );
    } catch (punchError) {
      setError(extractErrorMessage(punchError));
    } finally {
      punchInProgressRef.current = false;
      setIsPunching(false);
    }
  };

  const startCamera = async () => {
    if (
      cameraStartInProgressRef.current ||
      isAttendanceLocked ||
      nonWorkingDay
    ) return;
    cameraStartInProgressRef.current = true;
    setIsOpeningCamera(true);
    try {
      setError("");
      setScanMessage("");
      if (!selfieConsent) {
        setError("Confirm the selfie attendance notice before opening the camera.");
        return;
      }
      if (attendanceMode === "FACE_WITH_LOCATION" && !locationConsent) {
        setError("Confirm location collection before recording attendance.");
        return;
      }
      if (!attendanceMode) {
        setError("Unable to load your attendance settings. Try again.");
        return;
      }
      if (officeLocationRequired && !record?.punchInTime) {
        const isInsideOffice = await checkOfficeLocation();
        if (!isInsideOffice) return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Camera access is unavailable on this device. Use a camera-enabled device or contact HR.",
        );
        return;
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 720 },
            height: { ideal: 960 },
          },
        });
      } catch (cameraError) {
        setError(
          cameraError instanceof Error &&
            cameraError.name === "NotAllowedError"
            ? "Camera permission was not granted. Allow camera access to record attendance."
            : extractErrorMessage(cameraError),
        );
        return;
      }
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      setScanMessage("Camera ready. Your selfie will be captured automatically.");
    } finally {
      cameraStartInProgressRef.current = false;
      setIsOpeningCamera(false);
    }
  };

  useEffect(() => {
    if (!cameraStream || scanInProgressRef.current) return;
    let isCurrent = true;
    scanInProgressRef.current = true;
    const wait = (milliseconds: number) =>
      new Promise((resolve) => window.setTimeout(resolve, milliseconds));

    const captureAndPunch = async () => {
      let video = videoRef.current;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        if (!isCurrent) return;
        if (
          video?.readyState &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
        ) {
          break;
        }
        await wait(120);
        video = videoRef.current;
      }
      if (!video?.videoWidth || !video.videoHeight) {
        throw new Error("The camera image is not ready. Try again.");
      }
      setIsPunching(true);
      punchInProgressRef.current = true;
      const pendingLocation =
        attendanceMode === "FACE_WITH_LOCATION" ||
        (!record?.punchInTime && officeLocationRequired)
          ? getCurrentLocation().then(
              (value) => ({ value, error: null as unknown }),
              (locationError) => ({ value: undefined, error: locationError }),
            )
          : null;
      try {
        setScanMessage("Hold still. Taking your selfie...");
        await wait(700);
        if (!isCurrent) return;
        const selfie = await captureFaceSnapshot(video);
        if (!isCurrent) return;
        setScanMessage("Uploading selfie and recording attendance...");
        const resolvedLocation = pendingLocation ? await pendingLocation : null;
        if (resolvedLocation?.error) throw resolvedLocation.error;
        const nextRecord = await attendanceService.punchWithSelfie(
          selfie,
          resolvedLocation?.value,
        );
        if (!isCurrent) return;
        attendanceSignatureRef.current =
          getAttendanceSignature(nextRecord);
        setRecord(nextRecord);
        setLocationConsent(Boolean(nextRecord.locationTrackingConsentAt));
        window.dispatchEvent(new Event("attendance:record-updated"));
        setScanMessage(
          nextRecord.punchOutTime
            ? "Punch-out recorded. Your selfie is pending admin review."
            : "Punch-in recorded. Your selfie is pending admin review.",
        );
        showToast(
          nextRecord.punchOutTime
            ? "Punch out recorded."
            : "Punch in recorded.",
          "success",
        );
        stopCamera();
      } catch (scanError) {
        if (isCurrent) {
          setError(extractErrorMessage(scanError));
          stopCamera();
        }
      } finally {
        scanInProgressRef.current = false;
        punchInProgressRef.current = false;
        if (isCurrent) setIsPunching(false);
      }
    };

    void captureAndPunch().catch((scanError) => {
      if (isCurrent) {
        setError(extractErrorMessage(scanError));
        stopCamera();
        setIsPunching(false);
      }
      scanInProgressRef.current = false;
    });
    return () => {
      isCurrent = false;
      scanInProgressRef.current = false;
    };
  }, [
    attendanceMode,
    cameraStream,
    showToast,
    stopCamera,
  ]);

  const handleLocationConsentChange = async (consent: boolean) => {
    if (record?.punchInTime && !record.punchOutTime) {
      setIsUpdatingLocationConsent(true);
      setError("");
      try {
        await attendanceService.setLocationTrackingConsent(consent);
        setLocationConsent(consent);
        window.dispatchEvent(new Event("attendance:record-updated"));
        showToast(
          consent
            ? "Movement location updates enabled."
            : "Movement location updates turned off.",
          "info",
        );
      } catch (consentError) {
        setError(extractErrorMessage(consentError));
      } finally {
        setIsUpdatingLocationConsent(false);
      }
      return;
    }
    setLocationConsent(consent);
  };

  const handleSelfieConsentChange = async (consent: boolean) => {
    setIsUpdatingSelfieConsent(true);
    setError("");
    try {
      const result = await attendanceService.setSelfieConsent(consent);
      setSelfieConsent(result.consented);
      showToast(
        result.consented
          ? "Attendance selfie consent saved for future punches."
          : "Attendance selfie consent withdrawn.",
        "info",
      );
    } catch (consentError) {
      setError(extractErrorMessage(consentError));
    } finally {
      setIsUpdatingSelfieConsent(false);
    }
  };

  const isPunchedIn = Boolean(record?.punchInTime);
  const isPunchedOut = Boolean(record?.punchOutTime);
  const punchActionLabel = isPunchedIn ? "Punch out" : "Punch in";

  return (
    <section className="surface" aria-labelledby="attendance-punch-title">
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${isPunchedOut ? "bg-primary-100 text-primary-600 dark:bg-night-raised dark:text-ink-muted" : isPunchedIn ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-primary-50 text-primary-700 dark:bg-night-panel dark:text-ink-soft"}`}
          >
            {isPunchedOut ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Clock3 className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <h2
              id="attendance-punch-title"
              className="font-heading text-2xl font-semibold text-primary-900 dark:text-ink"
            >
              Today&apos;s attendance
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              {isLoading
                ? "Checking today’s attendance..."
                : isPunchedOut
                  ? `Completed · in ${new Date(record!.punchInTime!).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · out ${new Date(record!.punchOutTime!).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                  : isPunchedIn
                    ? `Punched in at ${new Date(record!.punchInTime!).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                    : "No punch recorded today"}
            </p>
          </div>
        </div>

        {!allowFace && record?.stationApprovalStatus === "PENDING" && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            This station entry is pending admin approval.
          </p>
        )}
        {!allowFace && record?.stationApprovalStatus === "APPROVED" && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            This station entry is approved.
          </p>
        )}
        {officeLocationRequired && !isPunchedIn && !isPunchedOut && (
          <div className="space-y-3 rounded-xl bg-secondary-50 px-4 py-3 text-sm text-secondary-800 dark:bg-secondary-500/10 dark:text-secondary-200">
            <p>
              Punch-in is available only within {officeLocationRadiusMeters}{" "}
              meters of the office. Your location is checked automatically.
              This proximity check is not saved as attendance location.
            </p>
            <p role="status">
              {isCheckingOfficeLocation
                ? "Checking your location..."
                : officeLocationMessage}
            </p>
          </div>
        )}
        {isAttendanceLocked && (
          <p
            className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            role="status"
          >
            Attendance is locked for payroll this month. Punch changes are
            unavailable.
          </p>
        )}
        {nonWorkingDay && (
          <p
            className="rounded-xl bg-secondary-50 px-4 py-3 text-sm font-semibold text-secondary-800 dark:bg-secondary-500/10 dark:text-secondary-200"
            role="status"
          >
            {nonWorkingDay.type === "HOLIDAY"
              ? `${nonWorkingDay.name} is a holiday. Punch in and punch out are not allowed.`
              : "Sunday is a holiday. Punch in and punch out are not allowed."}
          </p>
        )}

        {allowFace && !selfieConsent && (
          <label className="flex items-start gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 text-sm leading-5 text-primary-600 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
            <input
              className="mt-1 h-4 w-4 shrink-0 accent-primary-700 dark:accent-primary-400"
              type="checkbox"
              checked={selfieConsent}
              onChange={(event) =>
                void handleSelfieConsentChange(event.target.checked)
              }
              disabled={
                Boolean(cameraStream) ||
                isUpdatingSelfieConsent ||
                isAttendanceLocked ||
                Boolean(nonWorkingDay)
              }
            />
            <span>
              I consent to attendance selfie capture and upload for future
              punches. This choice is saved to my employee account. Images are
              stored privately for 90 days and flagged for admin review.
            </span>
          </label>
        )}
        {allowFace && selfieConsent && (
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200 sm:flex-row sm:items-center sm:justify-between">
            <span>Attendance selfie consent is saved for future punches.</span>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSelfieConsentChange(false)}
              isLoading={isUpdatingSelfieConsent}
              disabled={
                Boolean(cameraStream) ||
                isAttendanceLocked ||
                Boolean(nonWorkingDay)
              }
            >
              Withdraw consent
            </Button>
          </div>
        )}

        {!cameraStream && !isPunchedOut && (
          <div className="grid gap-3">
            {allowFace && (
              <Button
                className="min-h-12 w-full"
                onClick={() => void startCamera()}
                disabled={
                  isLoading ||
                  isOpeningCamera ||
                  isPunching ||
                  isCheckingOfficeLocation ||
                  isAttendanceLocked ||
                  nonWorkingDay !== null ||
                  !attendanceMode ||
                  !selfieConsent ||
                  (officeLocationRequired &&
                    !isPunchedIn &&
                    insideOfficeGeofence !== true)
                }
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {isPunchedIn
                  ? "Take selfie to punch out"
                  : "Take selfie to punch in"}
              </Button>
            )}
            {!allowFace && (
              <Button
                variant="outline"
                className="min-h-12 w-full"
                onClick={() => void performManualPunch()}
                isLoading={isPunching}
                disabled={
                  isLoading ||
                  isPunching ||
                  isAttendanceLocked ||
                  Boolean(nonWorkingDay)
                }
              >
                {isPunchedIn ? "Punch out manually" : "Punch in manually"}
              </Button>
            )}
          </div>
        )}
        {allowFace && isPunchedIn && !selfieConsent && !isPunchedOut && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            You withdrew selfie consent. Give consent again to punch out with a
            selfie.
          </p>
        )}

        {allowFace &&
          attendanceMode === "FACE_WITH_LOCATION" &&
          !isPunchedOut && (
            <label className="flex items-start gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 text-sm leading-5 text-primary-600 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
              <input
                className="mt-1 h-4 w-4 shrink-0 accent-primary-700 dark:accent-primary-400"
                type="checkbox"
                checked={locationConsent}
                onChange={(event) =>
                  void handleLocationConsentChange(event.target.checked)
                }
                disabled={
                  Boolean(cameraStream) ||
                  isUpdatingLocationConsent ||
                  isAttendanceLocked ||
                  Boolean(nonWorkingDay)
                }
              />
              <span>
                I consent to GPS collection with punch-in and punch-out, and
                movement updates during this shift while this app remains open.
                You can turn off movement updates during your shift. Location
                access is required for this mode.
              </span>
            </label>
          )}

        {cameraStream && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl bg-gray-950">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="aspect-[3/4] max-h-[60dvh] w-full object-contain"
                aria-label="Live camera preview for selfie attendance"
              />
              <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />{" "}
                Camera active
              </span>
              <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-primary-900/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                {punchActionLabel}
              </span>
            </div>
            <p
              className="text-sm text-primary-700 dark:text-ink-soft"
              role="status"
            >
              {scanMessage || "Hold still for the automatic selfie."}
            </p>
            <Button
              variant="outline"
              className="min-h-12 w-full"
              onClick={stopCamera}
              disabled={isPunching}
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" /> Stop camera
            </Button>
          </div>
        )}

        <div className="flex items-start gap-2 border-t border-primary-100 pt-4 text-xs leading-5 text-primary-500 dark:border-night-line dark:text-ink-muted">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
            aria-hidden="true"
          />
          <span>
            {allowFace
              ? attendanceMode === "FACE_WITH_LOCATION"
                ? "Face verification is temporarily disabled. One consented selfie is uploaded as punch evidence and flagged for admin review; it is stored privately for 90 days. Punch location and movement updates are collected only while location consent is enabled and this app remains open."
                : "Face verification is temporarily disabled. One consented selfie is uploaded as punch evidence and flagged for admin review; it is stored privately for 90 days."
              : "This shared station records manual attendance for the selected employee."}
          </span>
        </div>
        {error && (
          <p
            className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
            role="alert"
          >
            {error}
          </p>
        )}
        {scanMessage && !cameraStream && !error && (
          <p
            className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300"
            role="status"
          >
            {scanMessage}
          </p>
        )}
      </div>
    </section>
  );
};

export default PunchInOut;
