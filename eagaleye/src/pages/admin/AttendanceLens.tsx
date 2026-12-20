import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Camera, CameraOff, CheckCircle2, LogOut } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { attendanceService } from "../../services/attendanceService";
import type {
  AttendanceKioskStatus,
  FaceAttendanceChallenge,
  KioskFacePunchResult,
} from "../../services/attendanceService";
import { captureFaceSnapshot } from "../../utils/faceRecognition";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { GeoLocation } from "../../types";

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
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? "Allow device location access to use the face attendance kiosk."
              : "Unable to get the device location. Check location services and try again.",
          ),
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  });

const waitForVideoReady = async (video: HTMLVideoElement) => {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
    await new Promise((resolve) => window.setTimeout(resolve, 100));
  }
  throw new Error("The camera image is not ready. Try again.");
};

const formatPunchTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const AttendanceLens = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<AttendanceKioskStatus | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [challenge, setChallenge] =
    useState<FaceAttendanceChallenge | null>(null);
  const [faceConsent, setFaceConsent] = useState(false);
  const [locationConsent, setLocationConsent] = useState(false);
  const [result, setResult] = useState<KioskFacePunchResult | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [deviceLocation, setDeviceLocation] = useState<GeoLocation | null>(
    null,
  );
  const [locationLoading, setLocationLoading] = useState(true);
  const [locationError, setLocationError] = useState("");
  const [cameraLoading, setCameraLoading] = useState(false);
  const [captureLoading, setCaptureLoading] = useState(false);
  const [submittingPunch, setSubmittingPunch] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [scanMessage, setScanMessage] = useState("");
  const [error, setError] = useState("");

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    setChallenge(null);
    setCaptureLoading(false);
    setSubmittingPunch(false);
    setScanStep(0);
    setCountdown(null);
    setScanMessage("");
  }, []);

  useEffect(() => {
    if (!videoRef.current || !cameraStream) return;
    videoRef.current.srcObject = cameraStream;
  }, [cameraStream]);

  useEffect(
    () => () => {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    setError("");
    try {
      const currentStatus = await attendanceService.getKioskStatus();
      setStatus(currentStatus);
      return currentStatus;
    } catch (statusError) {
      setError(extractErrorMessage(statusError));
      return null;
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const refreshDeviceLocation = useCallback(async () => {
    setLocationLoading(true);
    setLocationError("");
    try {
      const currentLocation = await getCurrentLocation();
      setDeviceLocation(currentLocation);
      return currentLocation;
    } catch (locationError) {
      setDeviceLocation(null);
      setLocationError(extractErrorMessage(locationError));
      return null;
    } finally {
      setLocationLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    setStatusLoading(true);
    attendanceService
      .getKioskStatus()
      .then((currentStatus) => {
        if (isCurrent) setStatus(currentStatus);
      })
      .catch((statusError) => {
        if (isCurrent) setError(extractErrorMessage(statusError));
      })
      .finally(() => {
        if (isCurrent) setStatusLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;
    getCurrentLocation()
      .then((currentLocation) => {
        if (isCurrent) setDeviceLocation(currentLocation);
      })
      .catch((locationError) => {
        if (isCurrent) setLocationError(extractErrorMessage(locationError));
      })
      .finally(() => {
        if (isCurrent) setLocationLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (user?.role !== "admin" && user?.role !== "hr") {
    return (
      <Navigate
        to={user?.role === "superadmin" ? "/super-admin" : "/dashboard"}
        replace
      />
    );
  }

  const isPunchingDisabled =
    statusLoading ||
    !status ||
    status.attendanceLocked ||
    Boolean(status.nonWorkingDay) ||
    locationLoading ||
    !deviceLocation;

  const openCamera = async () => {
    if (!faceConsent || isPunchingDisabled || cameraLoading) return;
    setCameraLoading(true);
    setError("");
    setResult(null);
    try {
      const currentStatus = await refreshStatus();
      if (
        !currentStatus ||
        currentStatus.attendanceLocked ||
        currentStatus.nonWorkingDay
      ) {
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Camera access is unavailable on this device. Use a camera-enabled device or contact HR.",
        );
      }
      const nextChallenge =
        await attendanceService.createKioskFaceChallenge();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
      });
      cameraStreamRef.current = stream;
      setChallenge(nextChallenge);
      setCameraStream(stream);
    } catch (cameraError) {
      setError(
        cameraError instanceof Error &&
          cameraError.name === "NotAllowedError"
          ? "Camera permission was not granted. Allow camera access to record attendance."
          : extractErrorMessage(cameraError),
      );
    } finally {
      setCameraLoading(false);
    }
  };

  useEffect(() => {
    if (!cameraStream || !challenge) return;
    let cancelled = false;
    const wait = (milliseconds: number) =>
      new Promise((resolve) => window.setTimeout(resolve, milliseconds));

    const captureGuidedFrame = async (
      step: number,
      prompt: string,
    ): Promise<Blob | null> => {
      if (cancelled) return null;
      setScanStep(step);
      setScanMessage(prompt);
      for (let seconds = 3; seconds > 0; seconds -= 1) {
        if (cancelled) return null;
        setCountdown(seconds);
        await wait(1000);
      }
      setCountdown(null);
      const video = videoRef.current;
      if (!video) throw new Error("The attendance camera is not available.");
      await waitForVideoReady(video);
      if (cancelled) return null;
      return captureFaceSnapshot(video);
    };

    const runFaceScan = async () => {
      setCaptureLoading(true);
      setError("");
      try {
        const video = videoRef.current;
        if (!video) throw new Error("The attendance camera is not available.");
        await waitForVideoReady(video);

        const startingFrame = await captureGuidedFrame(
          1,
          "Look straight at the camera and hold still.",
        );
        if (!startingFrame || cancelled) return;

        const movementFrame = await captureGuidedFrame(2, challenge.prompt);
        if (!movementFrame || cancelled) return;

        const locationPromise = getCurrentLocation().then(
          (location) => ({ location }),
          (locationError) => ({ locationError }),
        );
        const returnFrame = await captureGuidedFrame(
          3,
          "Return your head to the center and hold still.",
        );
        if (!returnFrame || cancelled) return;

        setCountdown(null);
        setScanMessage("Verifying face and device location...");
        const locationResult = await locationPromise;
        if (cancelled) return;
        if ("locationError" in locationResult) {
          setDeviceLocation(null);
          setLocationError(extractErrorMessage(locationResult.locationError));
          throw locationResult.locationError;
        }
        setDeviceLocation(locationResult.location);
        setLocationError("");

        setSubmittingPunch(true);
        setScanMessage("Recording attendance...");
        const punch = await attendanceService.punchWithKioskFace(
          challenge.challengeId,
          [startingFrame, movementFrame, returnFrame],
          locationConsent,
          locationResult.location,
        );
        if (cancelled) return;
        setResult(punch);
        setFaceConsent(false);
        setLocationConsent(false);
        stopCamera();
      } catch (scanError) {
        if (cancelled) return;
        setError(extractErrorMessage(scanError));
        setFaceConsent(false);
        setLocationConsent(false);
        stopCamera();
      } finally {
        if (!cancelled) setCaptureLoading(false);
      }
    };

    void runFaceScan();
    return () => {
      cancelled = true;
    };
  }, [cameraStream, challenge, locationConsent, stopCamera]);

  const resetForNextEmployee = () => {
    setResult(null);
    setError("");
    setFaceConsent(false);
    setLocationConsent(false);
  };

  const signOut = async () => {
    stopCamera();
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-3xl flex-col justify-center gap-6 px-4 py-8 sm:px-6">
      <header className="text-center">
        <div className="mb-4 flex justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={submittingPunch}
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
        <p className="page-kicker">Shared attendance station</p>
        <h1 className="page-title">Face attendance</h1>
        <p className="page-subtitle mx-auto max-w-xl">
          Look into the camera to identify an active employee and record
          punch-in or punch-out.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error space-y-3">
          <p>{error}</p>
          {!status && (
            <Button
              type="button"
              variant="outline"
              isLoading={statusLoading}
              onClick={() => void refreshStatus()}
            >
              Retry attendance check
            </Button>
          )}
        </div>
      )}
      {statusLoading || locationLoading ? (
        <div className="flex min-h-40 items-center justify-center gap-3">
          <Spinner />
          {statusLoading
            ? "Checking attendance availability..."
            : "Checking device location..."}
        </div>
      ) : status?.attendanceLocked || status?.nonWorkingDay ? (
        <Card className="text-center">
          <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
            Attendance is unavailable today
          </h2>
          <p className="mt-2 text-sm text-primary-600 dark:text-ink-muted">
            {status.nonWorkingDay
              ? status.nonWorkingDay.type === "SUNDAY"
                ? "Punch-in and punch-out are disabled on Sundays."
                : `${status.nonWorkingDay.name} is a company holiday. Punch-in and punch-out are disabled.`
              : "Attendance is locked for this payroll period."}
          </p>
        </Card>
      ) : !deviceLocation ? (
        <Card className="space-y-4 text-center">
          <p className="text-sm text-primary-600 dark:text-ink-muted">
            {locationError ||
              "Turn on device location and allow this browser to access it before opening the face scanner."}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void refreshDeviceLocation()}
          >
            Retry device location
          </Button>
        </Card>
      ) : result ? (
        <Card className="space-y-5 text-center">
          <CheckCircle2
            className="mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
              {result.action === "PUNCH_IN" ? "Punch-in recorded" : "Punch-out recorded"}
            </h2>
            <p className="mt-2 text-primary-700 dark:text-ink-soft">
              {result.employee.name} · {result.employee.employeeCode}
            </p>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              {formatPunchTime(result.punchedAt)}
            </p>
          </div>
          <Button type="button" onClick={resetForNextEmployee}>
            Ready for next employee
          </Button>
        </Card>
      ) : (
        <Card className="space-y-5">
          {cameraStream ? (
            <>
              <div className="overflow-hidden rounded-2xl bg-primary-950">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  aria-label="Attendance face camera"
                  className="aspect-video max-h-[32rem] w-full object-cover"
                />
              </div>
              <div
                className="space-y-2 rounded-xl bg-primary-50 px-4 py-4 text-center text-primary-700 dark:bg-night-raised dark:text-ink-soft"
                aria-live="polite"
              >
                <p className="font-medium">
                  {scanMessage || "Preparing face scan..."}
                </p>
                {countdown !== null && (
                  <p className="font-heading text-3xl font-semibold">
                    {countdown}
                  </p>
                )}
                {scanStep > 0 && (
                  <p className="text-xs text-primary-500 dark:text-ink-muted">
                    Step {scanStep} of 3
                  </p>
                )}
                {captureLoading && <Spinner />}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={submittingPunch}
                onClick={() => {
                  stopCamera();
                  setFaceConsent(false);
                  setLocationConsent(false);
                }}
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Cancel scan
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <label className="flex items-start gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 text-sm leading-5 text-primary-600 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
                  <input
                    className="mt-1 h-4 w-4 shrink-0 accent-primary-700 dark:accent-primary-400"
                    type="checkbox"
                    checked={faceConsent}
                    onChange={(event) => setFaceConsent(event.target.checked)}
                  />
                  <span>
                    I consent to face identification for attendance and the
                    capture of one punch photo, stored privately for up to 90
                    days.
                  </span>
                </label>
                <label className="flex items-start gap-3 rounded-xl border border-primary-100 bg-white/70 p-3 text-sm leading-5 text-primary-600 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-muted">
                  <input
                    className="mt-1 h-4 w-4 shrink-0 accent-primary-700 dark:accent-primary-400"
                    type="checkbox"
                    checked={locationConsent}
                    onChange={(event) =>
                      setLocationConsent(event.target.checked)
                    }
                  />
                  <span>
                    I consent to location tracking if my attendance settings
                    require it. The office boundary may also be checked when
                    configured.
                  </span>
                </label>
              </div>
              <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted">
                The scanner checks only active, face-enrolled employees in this
                company. After you start, it automatically guides and captures
                the live head-movement check. Punches remain
                disabled on Sundays, company holidays, and payroll-locked dates.
                GPS is checked when this page opens and before each punch.
              </p>
              <Button
                type="button"
                fullWidth
                size="lg"
                isLoading={cameraLoading}
                disabled={!faceConsent || isPunchingDisabled || cameraLoading}
                onClick={() => void openCamera()}
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                Start face scan
              </Button>
            </>
          )}
        </Card>
      )}
    </main>
  );
};

export default AttendanceLens;
