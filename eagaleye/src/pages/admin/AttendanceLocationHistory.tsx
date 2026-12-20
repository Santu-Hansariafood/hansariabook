import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, Navigation } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField, SelectField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { employeeService } from "../../services/employeeService";
import { attendanceService } from "../../services/attendanceService";
import { extractErrorMessage } from "../../utils/errorHandler";
import { calculateTravelDistance } from "../../utils/locationTracking";
import type {
  AttendanceLocationHistory,
  AttendanceLocationRoutePoint,
  Employee,
} from "../../types";

const getIndiaDateValue = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
};

const formatLocationTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const formatDistance = (meters: number) =>
  meters >= 1000
    ? `${(meters / 1000).toFixed(2)} km`
    : `${Math.round(meters)} m`;

const createRoutePositions = (points: AttendanceLocationRoutePoint[]) => {
  const width = 720;
  const height = 320;
  const padding = 36;
  const longitudes = points.map((point) => point.lng);
  const latitudes = points.map((point) => point.lat);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const longitudeSpan = Math.max(maxLongitude - minLongitude, 0.00001);
  const latitudeSpan = Math.max(maxLatitude - minLatitude, 0.00001);
  const aspectRatio = Math.cos(
    ((minLatitude + maxLatitude) / 2 / 180) * Math.PI,
  );
  const adjustedLongitudeSpan = Math.max(
    longitudeSpan * Math.max(aspectRatio, 0.1),
    0.00001,
  );
  const scale = Math.min(
    (width - padding * 2) / adjustedLongitudeSpan,
    (height - padding * 2) / latitudeSpan,
  );
  const routeWidth = adjustedLongitudeSpan * scale;
  const routeHeight = latitudeSpan * scale;
  const offsetX = (width - routeWidth) / 2;
  const offsetY = (height - routeHeight) / 2;

  return points.map((point) => ({
    x:
      offsetX +
      ((point.lng - minLongitude) * Math.max(aspectRatio, 0.1)) * scale,
    y: height - offsetY - (point.lat - minLatitude) * scale,
  }));
};

const getPointLabel = (source: AttendanceLocationRoutePoint["source"]) =>
  source === "punch-in"
    ? "Punch-in"
    : source === "punch-out"
      ? "Punch-out"
      : "Travel point";

const AttendanceLocationHistoryPage = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(() => getIndiaDateValue(new Date()));
  const [history, setHistory] = useState<AttendanceLocationHistory | null>(
    null,
  );
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    employeeService
      .getAllPages()
      .then((items) => {
        if (!isCurrent) return;
        setEmployees(items);
        setEmployeeId(items[0]?._id ?? "");
      })
      .catch((loadError) => {
        if (isCurrent) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (isCurrent) setLoadingEmployees(false);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const loadHistory = async () => {
    if (!employeeId || !date) return;
    setLoadingHistory(true);
    setError("");
    setHistory(null);
    try {
      setHistory(await attendanceService.getLocationHistory(employeeId, date));
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setLoadingHistory(false);
    }
  };

  const points = history?.attendance?.routePoints ?? [];
  const distanceMeters = useMemo(() => calculateTravelDistance(points), [points]);
  const positions = useMemo(() => createRoutePositions(points), [points]);
  const polyline = positions.map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <p className="page-kicker">Attendance</p>
        <h1 className="page-title">Employee location history</h1>
        <p className="page-subtitle max-w-3xl">
          Review consented GPS points recorded during an employee&apos;s active
          shift. This history does not require an office location to be set.
        </p>
      </header>

      <Card className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(200px,0.7fr)_auto] sm:items-end">
          <SelectField
            id="location-history-employee"
            label="Employee"
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
            disabled={
              loadingEmployees || loadingHistory || employees.length === 0
            }
          >
            <option value="">Select employee</option>
            {employees.map((employee) => (
              <option key={employee._id} value={employee._id}>
                {employee.name} · {employee.employeeCode}
              </option>
            ))}
          </SelectField>
          <InputField
            id="location-history-date"
            label="Attendance date"
            type="date"
            value={date}
            max={getIndiaDateValue(new Date())}
            onChange={(event) => setDate(event.target.value)}
            disabled={loadingHistory}
          />
          <Button
            type="button"
            onClick={() => void loadHistory()}
            isLoading={loadingHistory}
            disabled={loadingEmployees || !employeeId || !date}
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            View route
          </Button>
        </div>
        <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted">
          Only employee location tracking consent is required. Location is
          collected while the employee is punched in and stops at punch-out or
          when consent is withdrawn.
        </p>
      </Card>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {loadingEmployees && (
        <div className="flex min-h-32 items-center justify-center">
          <Spinner size="lg" />
        </div>
      )}

      {loadingHistory && (
        <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
          <Spinner /> Loading employee location history...
        </div>
      )}

      {history && !loadingHistory && (
        <section className="space-y-5" aria-label="Daily employee route">
          <Card className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Employee
              </p>
              <p className="mt-1 font-semibold text-primary-900 dark:text-ink">
                {history.employee.name} · {history.employee.employeeCode}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Route distance
              </p>
              <p className="mt-1 font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                {formatDistance(distanceMeters)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                GPS points
              </p>
              <p className="mt-1 font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                {points.length.toLocaleString("en-IN")}
              </p>
            </div>
          </Card>

          {!history.attendance ? (
            <Card className="text-sm text-primary-600 dark:text-ink-muted">
              No attendance record was found for this employee on this date.
            </Card>
          ) : !history.attendance.locationTrackingConsentAt &&
            !history.attendance.locationTrackingConsentRevokedAt ? (
            <Card className="text-sm text-primary-600 dark:text-ink-muted">
              No location tracking consent was recorded for this shift, so no
              route points are available.
            </Card>
          ) : points.length === 0 ? (
            <Card className="text-sm text-primary-600 dark:text-ink-muted">
              Location tracking was consented to, but no GPS points were
              recorded for this shift.
            </Card>
          ) : (
            <>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                      Travel trace
                    </h2>
                    <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                      Points are connected in capture-time order. Straight-line
                      distance between GPS samples is an estimate, not road
                      distance.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-primary-600 dark:text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      Start
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-primary-600" />
                      Tracking
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      End
                    </span>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-primary-100 bg-primary-50/60 dark:border-night-line dark:bg-night-raised">
                  <svg
                    viewBox="0 0 720 320"
                    role="img"
                    aria-label={`Relative travel trace for ${history.employee.name} on ${history.date}`}
                    className="h-auto min-h-56 w-full"
                  >
                    <path
                      d="M36 80H684 M36 160H684 M36 240H684 M180 36V284 M360 36V284 M540 36V284"
                      fill="none"
                      stroke="currentColor"
                      strokeDasharray="3 7"
                      className="text-primary-200 dark:text-night-line"
                    />
                    {positions.length > 1 && (
                      <polyline
                        points={polyline}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        className="text-primary-700 dark:text-secondary-300"
                      />
                    )}
                    {positions.map((position, index) => {
                      const point = points[index];
                      const isStart = index === 0;
                      const isEnd = index === points.length - 1;
                      return (
                        <circle
                          key={`${point.source}-${point.capturedAt}-${index}`}
                          cx={position.x}
                          cy={position.y}
                          r={isStart || isEnd ? 7 : 3.5}
                          fill={
                            isStart
                              ? "#10b981"
                              : isEnd
                                ? "#f43f5e"
                                : "#4f6bed"
                          }
                        >
                          <title>
                            {`${getPointLabel(point.source)} ${index + 1} · ${formatLocationTime(point.capturedAt)}`}
                          </title>
                        </circle>
                      );
                    })}
                  </svg>
                </div>
                {history.attendance.locationTrackingConsentRevokedAt && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Location consent was withdrawn at{" "}
                    {formatLocationTime(
                      history.attendance.locationTrackingConsentRevokedAt,
                    )}
                    . Points after withdrawal are not included.
                  </p>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="flex items-center gap-2">
                  <Navigation
                    className="h-5 w-5 text-primary-700 dark:text-secondary-300"
                    aria-hidden="true"
                  />
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Tracked points
                  </h2>
                </div>
                <div className="max-h-[32rem] overflow-auto rounded-xl border border-primary-100 dark:border-night-line">
                  <table className="w-full min-w-[42rem] text-left text-sm">
                    <thead className="sticky top-0 bg-primary-50 text-xs uppercase tracking-wide text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                      <tr>
                        <th className="px-3 py-2.5">Point</th>
                        <th className="px-3 py-2.5">Captured</th>
                        <th className="px-3 py-2.5">Coordinates</th>
                        <th className="px-3 py-2.5">Accuracy</th>
                        <th className="px-3 py-2.5">Map</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-primary-100 dark:divide-night-line">
                      {points.map((point, index) => (
                        <tr
                          key={`${point.source}-${point.capturedAt}-${index}`}
                          className="text-primary-700 dark:text-ink-soft"
                        >
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {index + 1}. {getPointLabel(point.source)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock3
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              {formatLocationTime(point.capturedAt)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">
                            {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {point.accuracy === undefined
                              ? "—"
                              : `±${Math.round(point.accuracy)} m`}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <a
                              href={`https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lng}#map=17/${point.lat}/${point.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-primary-700 underline-offset-2 hover:underline dark:text-secondary-300"
                            >
                              View map
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default AttendanceLocationHistoryPage;
