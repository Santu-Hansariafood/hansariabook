import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraOff,
  CheckCircle2,
  Clock3,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import Button from "../../components/ui/Button";
import LazyImage from "../../components/ui/LazyImage";
import { useToast } from "../../context/ToastContext";
import {
  attendanceService,
  type FaceAttendanceChallenge,
} from "../../services/attendanceService";
import { employeeService } from "../../services/employeeService";
import { captureFaceSnapshot } from "../../utils/faceRecognition";
import { extractErrorMessage } from "../../utils/errorHandler";
import { useVisibleInterval } from "../../hooks/useVisibleInterval";
import type {
  AttendanceMode,
  AttendanceRecord,
  Employee,
  FaceProfileStatus,
  GeoLocation,
} from "../../types";

type FaceScanResult = "matched" | "not-matched";

type FaceScanStage = "idle" | "center" | "move" | "front" | "verifying";

const faceScanStageOrder = ["center", "move", "front"] as const;
const faceScanStageLabels = ["Look straight", "Move as shown", "Look straight"];
const faceScanSettleMs = { center: 500, move: 3500, front: 1500 } as const;
const maxFaceGuidanceAttempts = 10;

const hasApiErrorCode = (error: unknown, code: string) => {
  if (typeof error !== "object" || error === null || !("response" in error)) {
    return false;
  }
  const response = error.response;
  if (
    typeof response !== "object" ||
    response === null ||
    !("data" in response)
  ) {
    return false;
  }
  const data = response.data;
  return (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    data.code === code
  );
};

const getAttendanceSignature = (record: AttendanceRecord | null) =>
  record
    ? [
        record._id,
        record.punchInTime,
        record.punchOutTime,
        record.status,
        record.locationTrackingConsentAt,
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
              ? "Location permission was denied. Allow location access to use face attendance with location."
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
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const attendanceSignatureRef = useRef<string | null>(null);
  const attendanceRefreshInProgressRef = useRef(false);
  const [record, setRecord] = useState<AttendanceRecord | null>(null);
  const [faceProfile, setFaceProfile] = useState<FaceProfileStatus | null>(
    null,
  );
  const [employeeIdentity, setEmployeeIdentity] = useState<
    Pick<Employee, "name" | "employeeCode"> | null
  >(null);
  const [faceChallenge, setFaceChallenge] =
    useState<FaceAttendanceChallenge | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPunching, setIsPunching] = useState(false);
  const [faceConsent, setFaceConsent] = useState(false);
  const [locationConsent, setLocationConsent] = useState(false);
  const [isUpdatingLocationConsent, setIsUpdatingLocationConsent] =
    useState(false);
  const [attendanceMode, setAttendanceMode] = useState<AttendanceMode | null>(
    null,
  );
  const [error, setError] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [scanStage, setScanStage] = useState<FaceScanStage>("idle");
  const [faceScanResult, setFaceScanResult] =
    useState<FaceScanResult | null>(null);
  const [referencePhotoFailed, setReferencePhotoFailed] = useState(false);

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    setFaceChallenge(null);
    setScanStage("idle");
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
      const currentRecord = await attendanceService.getTodayRecord(employeeId);
      if (punchInProgressRef.current) return;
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
  }, [employeeId]);

  useVisibleInterval(() => {
    void refreshAttendance();
  }, 30_000);

  useEffect(() => {
    let isCurrent = true;
    const loadPunchData = async () => {
      setIsLoading(true);
      const [attendanceResult, profileResult, employeeResult] =
        await Promise.allSettled([
          attendanceService.getTodayRecord(employeeId),
          allowFace
            ? employeeService.getFaceProfile(employeeId)
            : Promise.resolve(null),
          allowFace
            ? employeeService.getById(employeeId)
            : Promise.resolve(null),
        ]);
      if (!isCurrent) return;
      if (attendanceResult.status === "fulfilled") {
        const currentRecord = attendanceResult.value;
        attendanceSignatureRef.current =
          getAttendanceSignature(currentRecord);
        setRecord(currentRecord);
        setLocationConsent(Boolean(currentRecord?.locationTrackingConsentAt));
      } else setError(extractErrorMessage(attendanceResult.reason));
      if (profileResult.status === "fulfilled")
        setFaceProfile(profileResult.value);
      else if (
        (profileResult.reason as { response?: { status?: number } })?.response
          ?.status !== 404
      ) {
        setError(extractErrorMessage(profileResult.reason));
      }
      if (employeeResult.status === "fulfilled") {
        const employee = employeeResult.value;
        setAttendanceMode(employee?.attendanceMode ?? "FACE_ONLY");
        setEmployeeIdentity(
          employee
            ? { name: employee.name, employeeCode: employee.employeeCode }
            : null,
        );
      } else {
        setError(extractErrorMessage(employeeResult.reason));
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
    setReferencePhotoFailed(false);
  }, [faceProfile?.profileImageUrl]);

  useEffect(
    () => () => {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const performManualPunch = async () => {
    if (punchInProgressRef.current || record?.punchOutTime) return;
    punchInProgressRef.current = true;
    setIsPunching(true);
    setError("");
    try {
      if (attendanceMode === "FACE_WITH_LOCATION" && !locationConsent) {
        throw new Error(
          "Confirm location collection before punching in or out.",
        );
      }
      const location =
        attendanceMode === "FACE_WITH_LOCATION"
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
      setFaceScanResult(null);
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
    setError("");
    setScanMessage("");
    setFaceScanResult(null);
    if (!faceConsent) {
      setError(
        "Confirm the face-verification notice before opening the camera.",
      );
      return;
    }
    if (attendanceMode === "FACE_WITH_LOCATION" && !locationConsent) {
      setError(
        "Confirm location collection for punch times and movement updates before using face attendance.",
      );
      return;
    }
    if (!attendanceMode) {
      setError("Unable to load your face attendance settings. Try again.");
      return;
    }
    if (!faceProfile?.hasFaceProfile) {
      setError(
        "Face attendance is not enrolled for this account. Ask HR to enroll your face before punching in or out.",
      );
      return;
    }
    if (!faceProfile.profileImageUrl || referencePhotoFailed) {
      setError(
        "The enrolled face photo is unavailable, so the employee cannot be visually verified. Ask HR to re-enroll the face photo.",
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera access is unavailable on this device. Use a camera-enabled device or contact HR.",
      );
      return;
    }
    // Ask the server for the liveness prompt while the camera warms up so the
    // scan can start the moment the video is ready.
    const challengePromise = attendanceService.createFaceChallenge();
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
      void challengePromise.catch(() => undefined);
      setError(
        cameraError instanceof Error &&
          cameraError.name === "NotAllowedError"
          ? "Camera permission was not granted. Allow camera access to record attendance."
          : extractErrorMessage(cameraError),
      );
      return;
    }
    let challenge: FaceAttendanceChallenge;
    try {
      challenge = await challengePromise;
    } catch (challengeError) {
      stream.getTracks().forEach((track) => track.stop());
      setError(extractErrorMessage(challengeError));
      return;
    }
    cameraStreamRef.current = stream;
    setFaceChallenge(challenge);
    setCameraStream(stream);
    setScanStage("center");
    setScanMessage("Camera ready. Look straight at the camera.");
  };

  useEffect(() => {
    if (!cameraStream || !faceChallenge || scanInProgressRef.current) return;
    let isCurrent = true;
    scanInProgressRef.current = true;
    const wait = (milliseconds: number) =>
      new Promise((resolve) => window.setTimeout(resolve, milliseconds));

    const scan = async () => {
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
        throw new Error("The camera image is not ready. Try the face scan again.");
      }
      setIsPunching(true);
      // Prefetch the GPS fix (location mode) while the frames are captured so
      // the punch does not wait on it afterwards.
      const pendingLocation =
        attendanceMode === "FACE_WITH_LOCATION"
          ? getCurrentLocation().then(
              (value) => ({ value, error: null as unknown }),
              (locationError) => ({ value: undefined, error: locationError }),
            )
          : null;
      const frames: Blob[] = [];
      try {
        setScanStage("center");
        setScanMessage("AI is checking your position. Look at the camera.");
        let faceReady = false;
        let lastGuidanceMessage =
          "Move your face into view and face the camera.";
        for (let attempt = 0; attempt < maxFaceGuidanceAttempts; attempt += 1) {
          if (!isCurrent) return;
          const guidance = await attendanceService.getFaceCameraGuidance(
            faceChallenge.challengeId,
            await captureFaceSnapshot(video),
          );
          if (!isCurrent) return;
          lastGuidanceMessage = guidance.message;
          setScanMessage(guidance.message);
          if (guidance.ready) {
            faceReady = true;
            break;
          }
          if (attempt < maxFaceGuidanceAttempts - 1) await wait(750);
        }
        if (!faceReady) {
          throw new Error(lastGuidanceMessage);
        }
        if (!isCurrent) return;
        setScanMessage("Step 1 of 3 — face found. Look straight at the camera.");
        await wait(faceScanSettleMs.center);
        if (!isCurrent) return;
        frames.push(await captureFaceSnapshot(video));
        if (!isCurrent) return;

        setScanStage("move");
        setScanMessage(`Step 2 of 3 — ${faceChallenge.prompt}`);
        await wait(faceScanSettleMs.move);
        if (!isCurrent) return;
        frames.push(await captureFaceSnapshot(video));
        if (!isCurrent) return;

        setScanStage("front");
        setScanMessage("Step 3 of 3 — return to center and look straight at the camera.");
        await wait(faceScanSettleMs.front);
        if (!isCurrent) return;
        frames.push(await captureFaceSnapshot(video));

        punchInProgressRef.current = true;
        setScanStage("verifying");
        setScanMessage("Verifying your face and movement…");
        const resolvedLocation = pendingLocation ? await pendingLocation : null;
        if (resolvedLocation?.error) throw resolvedLocation.error;
        const nextRecord = await attendanceService.punchWithFace(
          faceChallenge.challengeId,
          frames,
          resolvedLocation?.value,
        );
        if (!isCurrent) return;
        attendanceSignatureRef.current =
          getAttendanceSignature(nextRecord);
        setRecord(nextRecord);
        setFaceScanResult("matched");
        setScanMessage("");
        setLocationConsent(Boolean(nextRecord.locationTrackingConsentAt));
        window.dispatchEvent(new Event("attendance:record-updated"));
        showToast(
          nextRecord.punchOutTime
            ? "Punch out recorded."
            : "Punch in recorded.",
          "success",
        );
        stopCamera();
      } catch (scanError) {
        if (isCurrent) {
          if (hasApiErrorCode(scanError, "FACE_NOT_MATCHED")) {
            setFaceScanResult("not-matched");
          }
          setError(extractErrorMessage(scanError));
          stopCamera();
        }
      } finally {
        scanInProgressRef.current = false;
        punchInProgressRef.current = false;
        if (isCurrent) setIsPunching(false);
      }
    };

    void scan().catch((scanError) => {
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
    faceChallenge,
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

  const isPunchedIn = Boolean(record?.punchInTime);
  const isPunchedOut = Boolean(record?.punchOutTime);
  const punchActionLabel = isPunchedIn ? "Punch out" : "Punch in";
  const scanStepIndex =
    scanStage === "idle"
      ? -1
      : scanStage === "verifying"
        ? faceScanStageOrder.length
        : faceScanStageOrder.indexOf(scanStage);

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

        {allowFace && !isPunchedOut && (
          <label className="flex items-start gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 text-sm leading-5 text-primary-600 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
            <input
              className="mt-1 h-4 w-4 shrink-0 accent-primary-700 dark:accent-primary-400"
              type="checkbox"
              checked={faceConsent}
              onChange={(event) => setFaceConsent(event.target.checked)}
              disabled={Boolean(cameraStream)}
            />
            <span>
              I consent to sending temporary camera frames to the backend for
              AI face-position guidance and liveness verification. Guidance
              frames are discarded; only the verified punch image is stored
              privately for 90 days.
            </span>
          </label>
        )}

        {!cameraStream && !isPunchedOut && (
          <div className="grid gap-3">
            {allowFace && (
              <Button
                className="min-h-12 w-full"
                onClick={() => void startCamera()}
                disabled={
                  isLoading ||
                  isPunching ||
                  !attendanceMode ||
                  !faceConsent ||
                  !faceProfile?.hasFaceProfile ||
                  !faceProfile.profileImageUrl ||
                  referencePhotoFailed
                }
              >
                <ScanFace className="h-4 w-4" aria-hidden="true" />
                {isPunchedIn
                  ? "Scan face to punch out"
                  : "Scan face to punch in"}
              </Button>
            )}
            {!allowFace && (
              <Button
                variant="outline"
                className="min-h-12 w-full"
                onClick={() => void performManualPunch()}
                isLoading={isPunching}
                disabled={isLoading || isPunching}
              >
                {isPunchedIn ? "Punch out manually" : "Punch in manually"}
              </Button>
            )}
          </div>
        )}

        {allowFace && faceProfile?.hasFaceProfile && !isPunchedOut && (
          <div className="flex items-center gap-4 rounded-xl border border-primary-100 bg-white/70 p-3 dark:border-night-line dark:bg-night-panel/80">
            {faceProfile.profileImageUrl && !referencePhotoFailed ? (
              <LazyImage
                src={faceProfile.profileImageUrl}
                alt={`Enrolled face reference for ${employeeIdentity?.name ?? "employee"}`}
                className="h-20 w-20 shrink-0 rounded-lg border border-primary-200 object-cover dark:border-night-line"
                onError={() => setReferencePhotoFailed(true)}
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-xs text-primary-500 dark:bg-night-raised dark:text-ink-muted">
                No photo
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Employee being verified
              </p>
              <p className="mt-1 truncate font-medium text-primary-900 dark:text-ink">
                {employeeIdentity?.name ?? "Your employee profile"}
              </p>
              {employeeIdentity?.employeeCode && (
                <p className="text-xs text-primary-500 dark:text-ink-muted">
                  {employeeIdentity.employeeCode}
                </p>
              )}
              <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                The live scan is checked against this enrolled photo.
              </p>
              {(!faceProfile.profileImageUrl || referencePhotoFailed) && (
                <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                  Reference photo unavailable. Ask HR to re-enroll it before
                  scanning.
                </p>
              )}
            </div>
          </div>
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
                disabled={Boolean(cameraStream) || isUpdatingLocationConsent}
              />
              <span>
                I consent to GPS collection with punch-in and punch-out, and
                movement updates during this shift while this app remains open.
                You can turn off movement updates during your shift. Location
                access is required for this mode.
              </span>
            </label>
          )}

        {allowFace &&
          !faceProfile?.hasFaceProfile &&
          !isLoading &&
          !isPunchedOut && (
            <p className="rounded-xl bg-primary-50 px-4 py-3 text-sm leading-5 text-primary-600 dark:bg-night-raised dark:text-ink-muted">
              Face attendance is not enrolled. Ask HR to enroll your face with
              your consent before recording attendance.
            </p>
          )}
        {faceScanResult && (
          <p
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              faceScanResult === "matched"
                ? "border-emerald-100 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-rose-100 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
            }`}
            role="status"
          >
            {faceScanResult === "matched"
              ? `YES — ${employeeIdentity?.name ?? "Employee"} matched the enrolled photo. Attendance was recorded.`
              : `NO — Face did not match ${employeeIdentity?.name ?? "the enrolled employee"}. Attendance was not recorded.`}
          </p>
        )}

        {cameraStream && (
          <div className="space-y-3">
            <ol
              className="flex items-start gap-2"
              aria-label="Face scan steps"
            >
              {faceScanStageOrder.map((stage, index) => {
                const isDone = index < scanStepIndex;
                const isActive = index === scanStepIndex;
                return (
                  <li
                    key={stage}
                    className="flex flex-1 flex-col gap-1.5"
                    aria-current={isActive ? "step" : undefined}
                  >
                    <span
                      className={`h-1.5 w-full rounded-full transition-colors ${
                        isDone
                          ? "bg-emerald-400"
                          : isActive
                            ? "bg-primary-600"
                            : "bg-primary-100 dark:bg-night-raised"
                      }`}
                    />
                    <span
                      className={`text-center text-[11px] font-medium leading-4 ${
                        isActive
                          ? "text-primary-800 dark:text-ink"
                          : "text-primary-400 dark:text-ink-muted"
                      }`}
                    >
                      {faceScanStageLabels[index]}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="relative overflow-hidden rounded-2xl bg-gray-950">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="aspect-[3/4] max-h-[60dvh] w-full object-contain"
                aria-label="Live camera preview for face attendance"
              />
              <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />{" "}
                Camera active
              </span>
              <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-primary-900/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                <ScanFace className="h-3.5 w-3.5" aria-hidden="true" />
                {punchActionLabel}
              </span>
            </div>
            <p
              className="text-sm text-primary-700 dark:text-ink-soft"
              role="status"
            >
              {scanMessage || "Position your face in the camera view."}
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
                ? "The server checks your signed-in employee profile, face liveness, and a one-use movement prompt. Only the verified punch photo and punch location are linked to the attendance record. Movement updates run across app pages only during the active shift, while location consent is enabled and this app remains open."
                : "The server checks your signed-in employee profile, face liveness, and a one-use movement prompt. Face verification is required to record employee attendance. One verified scan image is stored privately for 90 days; other camera frames are discarded."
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
