import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Cake,
  CalendarDays,
  ChevronDown,
  Clock3,
  Download,
  FileText,
  LifeBuoy,
  Package,
  ScanFace,
  UserRound,
  Wallet,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useVisibleInterval } from "../../hooks/useVisibleInterval";
import { attendanceService } from "../../services/attendanceService";
import { api } from "../../services/api";
import { employeeService } from "../../services/employeeService";
import { leaveBalanceService } from "../../services/leaveBalanceService";
import { leaveService } from "../../services/leaveService";
import { payslipService } from "../../services/payslipService";
import { salaryStructureService } from "../../services/salaryStructureService";
import { holidayService } from "../../services/holidayService";
import { shiftReminderService } from "../../services/shiftReminderService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type {
  AttendanceRecord,
  Employee,
  HolidaySummary,
  LeaveBalance,
  LeaveRequest,
  Payslip,
  SalaryStructure,
  TodayAttendanceData,
  UpcomingBirthday,
} from "../../types";

const formatRupees = (amount: number) =>
  amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });

const leaveName = (balance: LeaveBalance) =>
  typeof balance.leaveTypeId === "string" ? "Leave" : balance.leaveTypeId.name;

const formatJoined = (value?: string) =>
  value ? new Date(value).toLocaleDateString("en-IN") : "";

const formatIndiaDateOnly = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${value}T12:00:00+05:30`));

const birthdayCountdown = (daysUntil: number) =>
  daysUntil === 0
    ? "Today"
    : daysUntil === 1
      ? "Tomorrow"
      : `In ${daysUntil} days`;

interface LookupItem {
  _id: string;
  name?: string;
  title?: string;
}

const scanMethodLabels: Record<string, string> = {
  face: "Face scan",
  mobile: "Mobile",
  office: "Office",
  manual: "Manual",
};

const scanMethod = (record: AttendanceRecord) => {
  const source = record.punchOutSource ?? record.punchInSource;
  return source ? (scanMethodLabels[source] ?? source) : "—";
};

const formatClock = (value?: string) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const formatScanDate = (value?: string) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const scanStatusTone = (status: AttendanceRecord["status"]) => {
  switch (status) {
    case "PRESENT":
      return "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    case "LATE":
    case "HALF_DAY":
      return "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200";
    case "ABSENT":
      return "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300";
    default:
      return "bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft";
  }
};

const employeeShortcuts = [
  {
    title: "Scan",
    description: "Punch in and out with a face scan",
    path: "/attendance",
    icon: ScanFace,
  },
  {
    title: "Overtime",
    description: "Log and track overtime hours",
    path: "/overtime",
    icon: Clock3,
  },
  {
    title: "Leave",
    description: "Apply for time off",
    path: "/leave/apply",
    icon: CalendarDays,
  },
  {
    title: "Payslips",
    description: "View and download payslips",
    path: "/payslips",
    icon: FileText,
  },
  {
    title: "Assets",
    description: "Assets assigned to you",
    path: "/assets",
    icon: Package,
  },
  {
    title: "Support",
    description: "Raise a support request",
    path: "/support",
    icon: LifeBuoy,
  },
];

const EmployeeDashboard = () => {
  const { user } = useAuth();
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 639px)").matches,
  );
  const [areDetailsExpanded, setAreDetailsExpanded] = useState(false);
  const [isSalaryExpanded, setIsSalaryExpanded] = useState(false);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [salary, setSalary] = useState<SalaryStructure | null>(null);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [nonWorkingDay, setNonWorkingDay] =
    useState<TodayAttendanceData["nonWorkingDay"]>(null);
  const [recentScans, setRecentScans] = useState<AttendanceRecord[]>([]);
  const [holidaySummary, setHolidaySummary] = useState<HolidaySummary | null>(
    null,
  );
  const [upcomingBirthdays, setUpcomingBirthdays] = useState<
    UpcomingBirthday[]
  >([]);
  const [birthdayError, setBirthdayError] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloadingPayslip, setDownloadingPayslip] = useState(false);
  const [departmentName, setDepartmentName] = useState("");
  const [designationName, setDesignationName] = useState("");
  const [error, setError] = useState("");
  const [shiftReminderSetupError, setShiftReminderSetupError] = useState("");
  const attendanceSnapshotRef = useRef<string | null>(null);
  const attendanceRefreshInProgress = useRef(false);

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 639px)");
    const updateViewport = () => setIsMobileViewport(mobileQuery.matches);
    mobileQuery.addEventListener("change", updateViewport);
    return () => mobileQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    let isCurrent = true;
    let isSyncing = false;
    const syncShiftReminders = async () => {
      if (
        !user?.employeeId ||
        document.visibilityState !== "visible" ||
        isSyncing
      ) {
        return;
      }
      isSyncing = true;
      try {
        await shiftReminderService.autoEnable();
        if (isCurrent) setShiftReminderSetupError("");
      } catch (setupError) {
        console.error("Unable to activate shift push reminders:", setupError);
        if (isCurrent) {
          setShiftReminderSetupError(
            "Push reminders could not be activated. Shift-start email reminders remain available when email is configured.",
          );
        }
      } finally {
        isSyncing = false;
      }
    };
    void syncShiftReminders();
    document.addEventListener("visibilitychange", syncShiftReminders);
    return () => {
      isCurrent = false;
      document.removeEventListener("visibilitychange", syncShiftReminders);
    };
  }, [user?.employeeId]);

  useEffect(() => {
    let isCurrent = true;
    const loadDashboard = async () => {
      if (!user?.employeeId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const upcomingBirthdayData = employeeService
          .getUpcomingBirthdays()
          .then((items) => ({ items, error: "" }))
          .catch((birthdayLoadError) => ({
            items: [] as UpcomingBirthday[],
            error: extractErrorMessage(birthdayLoadError),
          }));
        const [
          employeeData,
          balanceData,
          salaryData,
          payslipData,
          requestData,
          attendanceData,
          holidayData,
          scanData,
          departmentLookup,
          designationLookup,
          birthdayData,
        ] = await Promise.all([
          employeeService.getById(user.employeeId),
          leaveBalanceService.getAll(),
          salaryStructureService.getMine(),
          payslipService.getAll(1, 3),
          leaveService.getMyRequests(),
          attendanceService.getTodayRecord(user.employeeId),
          holidayService.getSummary(),
          attendanceService.getRecords(1, 6, undefined, user.employeeId),
          api
            .get("/api/departments", { params: { page: 1, limit: 100 } })
            .catch(() => null),
          api
            .get("/api/designations", { params: { page: 1, limit: 100 } })
            .catch(() => null),
          upcomingBirthdayData,
        ]);
        if (!isCurrent) return;
        const departments = (departmentLookup?.data?.data?.items ??
          []) as LookupItem[];
        const designations = (designationLookup?.data?.data?.items ??
          []) as LookupItem[];
        setDepartmentName(
          departments.find((item) => item._id === employeeData.departmentId)
            ?.name ?? "",
        );
        setDesignationName(
          designations.find((item) => item._id === employeeData.designationId)
            ?.title ?? "",
        );
        setEmployee(employeeData);
        setBalances(balanceData.items);
        setSalary(salaryData);
        setPayslips(payslipData.items);
        setLeaveRequests(requestData);
        const attendanceRecord = attendanceData.record
          ? {
              ...attendanceData.record,
              attendanceLocked: attendanceData.attendanceLocked,
            }
          : null;
        setAttendance(attendanceRecord);
        setNonWorkingDay(attendanceData.nonWorkingDay);
        attendanceSnapshotRef.current = attendanceRecord
          ? [
              attendanceRecord._id,
              attendanceRecord.punchInTime,
              attendanceRecord.punchOutTime,
              attendanceRecord.status,
              attendanceRecord.locationTrackingConsentAt,
              attendanceRecord.attendanceLocked,
            ].join("|")
          : `locked:${attendanceData.attendanceLocked}`;
        setRecentScans(scanData.items);
        setHolidaySummary(holidayData);
        setUpcomingBirthdays(birthdayData.items);
        setBirthdayError(birthdayData.error);
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setLoading(false);
      }
    };
    void loadDashboard();
    return () => {
      isCurrent = false;
    };
  }, [user?.employeeId]);

  const refreshAttendance = useCallback(async () => {
    const employeeId = user?.employeeId;
    if (
      !employeeId ||
      document.visibilityState !== "visible" ||
      attendanceRefreshInProgress.current
    ) {
      return;
    }
    attendanceRefreshInProgress.current = true;
    try {
      const attendance = await attendanceService.getTodayRecord(employeeId);
      setNonWorkingDay(attendance.nonWorkingDay);
      const currentRecord = attendance.record
        ? {
            ...attendance.record,
            attendanceLocked: attendance.attendanceLocked,
          }
        : null;
      const signature = currentRecord
        ? [
            currentRecord._id,
            currentRecord.punchInTime,
            currentRecord.punchOutTime,
            currentRecord.status,
            currentRecord.locationTrackingConsentAt,
            currentRecord.attendanceLocked,
          ].join("|")
        : `locked:${attendance.attendanceLocked}`;
      if (signature !== attendanceSnapshotRef.current) {
        attendanceSnapshotRef.current = signature;
        setAttendance(currentRecord);
        if (currentRecord) {
          setRecentScans((current) => [
            currentRecord,
            ...current.filter((record) => record._id !== currentRecord._id),
          ].slice(0, 6));
        }
        window.dispatchEvent(new Event("attendance:record-updated"));
      }
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      attendanceRefreshInProgress.current = false;
    }
  }, [user?.employeeId]);

  useVisibleInterval(() => {
    void refreshAttendance();
  }, 30_000);

  const downloadLatestPayslip = async () => {
    const payslip = payslips[0];
    if (!payslip) return;
    setDownloadingPayslip(true);
    setError("");
    try {
      await payslipService.downloadPdf(payslip._id);
    } catch (downloadError) {
      setError(extractErrorMessage(downloadError));
    } finally {
      setDownloadingPayslip(false);
    }
  };

  const latestPayslip = payslips[0];
  const salaryDeduction = salary
    ? Number(salary.pfDeduction || 0) +
      Number(salary.esiDeduction || 0) +
      Number(salary.ptDeduction || 0)
    : 0;
  const estimatedNet = salary ? salary.grossSalary - salaryDeduction : null;
  const attendanceStatus = attendance?.punchOutTime
    ? "Day complete"
    : attendance?.punchInTime
      ? "Punched in"
      : "Not punched in";
  const recentLeaves = leaveRequests.slice(0, 3);
  const upcomingHolidays = holidaySummary?.upcoming ?? [];
  const showBirthdayPanel =
    upcomingBirthdays.length > 0 || Boolean(birthdayError);
  const profileRows: Array<[string, string]> = employee
    ? ([
        ["Employee code", employee.employeeCode],
        ["Designation", designationName],
        ["Department", departmentName],
        ["Employment type", employee.employmentType?.replace("_", " ") ?? ""],
        ["Status", employee.status],
        ["Joined", formatJoined(employee.joiningDate)],
        ["Mobile", employee.mobile],
        ["Email", employee.email ?? ""],
        ["UAN", employee.pfUan ?? ""],
        ["ESI number", employee.esicNumber ?? ""],
      ] as Array<[string, string]>).filter(([, value]) => Boolean(value))
    : [];
  const areDetailsVisible = !isMobileViewport || areDetailsExpanded;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-4">
      <header className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-primary-950 via-primary-950 to-secondary-950 px-5 py-6 text-white shadow-soft sm:flex-row sm:items-end sm:justify-between sm:px-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-secondary-200">
            Hansaria Book · Employee attendance
          </p>
          <h1 className="mt-2 font-heading text-3xl font-semibold text-white sm:text-4xl">
            Welcome, {user?.name}
          </h1>
          <p className="mt-2 text-sm text-primary-100">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        {employee && (
          <p className="rounded-xl bg-white/10 px-3 py-2 text-sm text-primary-50">
            {employee.employeeCode}
          </p>
        )}
      </header>

      {shiftReminderSetupError && (
        <p className="alert-error" role="status">
          {shiftReminderSetupError}
        </p>
      )}

      {loading ? (
        <div className="flex min-h-44 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <div className="alert-error" role="alert">
          {error}
        </div>
      ) : !user?.employeeId ? (
        <div className="surface p-5 text-sm text-primary-700 dark:text-ink-soft">
          Your account is not linked to an employee profile yet. Contact HR to
          enable your employee services.
        </div>
      ) : (
        <>
          {employee && profileRows.length > 0 && (
            <section
              className="surface overflow-hidden p-0 sm:p-6"
              aria-label="Your details"
            >
              <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-primary-50/80 to-secondary-50/60 p-4 dark:from-night-panel dark:to-night-raised sm:bg-none sm:p-0">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-primary-700 shadow-sm ring-1 ring-primary-100 transition-transform duration-300 dark:bg-night-panel dark:text-secondary-200 dark:ring-night-line motion-reduce:transition-none ${
                      areDetailsExpanded ? "scale-105 rotate-3" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <UserRound className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink sm:text-xl">
                      Your details
                    </h2>
                    <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                      Your profile and work information
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={areDetailsVisible}
                  aria-controls="employee-profile-details"
                  onClick={() =>
                    setAreDetailsExpanded((current) => !current)
                  }
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-primary-200 bg-white/80 px-3 text-xs font-semibold text-primary-700 transition duration-200 hover:border-secondary-400 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 active:scale-95 dark:border-night-line dark:bg-night-panel dark:text-ink-soft dark:hover:border-secondary-400 sm:hidden motion-reduce:transition-none"
                >
                  {areDetailsExpanded ? "Hide details" : "View details"}
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${
                      areDetailsExpanded ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
              <div
                id="employee-profile-details"
                aria-hidden={!areDetailsVisible}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none sm:grid-rows-[1fr] sm:opacity-100 ${
                  areDetailsVisible
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <dl className="grid min-h-0 grid-cols-1 gap-2 overflow-hidden p-4 pt-1 text-sm min-[360px]:grid-cols-2 sm:mt-4 sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:p-0 lg:grid-cols-5">
                  {profileRows.map(([label, value]) => (
                    <div
                      key={label}
                      className="min-w-0 rounded-xl border border-primary-100/80 bg-white/70 p-3 dark:border-night-line dark:bg-night-panel/70 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:dark:bg-transparent"
                    >
                      <dt className="text-xs text-primary-500 dark:text-ink-muted">
                        {label}
                      </dt>
                      <dd className="mt-1 truncate font-medium text-primary-900 dark:text-ink">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}

          <section aria-label="Quick access" className="space-y-3">
            <h2 className="page-kicker">Quick access</h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
              {employeeShortcuts.map((item) => {
                const scanUnavailable =
                  item.title === "Scan" && nonWorkingDay !== null;
                const unavailabilityMessage =
                  nonWorkingDay?.type === "HOLIDAY"
                    ? `${nonWorkingDay.name} is a holiday. Attendance scan is unavailable.`
                    : "Attendance scan is unavailable on Sunday.";
                const className =
                  "surface group flex flex-col gap-3 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-secondary-400 active:scale-95 max-sm:min-h-[76px] max-sm:items-center max-sm:justify-center max-sm:gap-1.5 max-sm:rounded-2xl max-sm:p-2 max-sm:text-center max-sm:shadow-lg max-sm:shadow-primary-950/10 max-sm:ring-1 max-sm:ring-white/70 max-sm:hover:-translate-y-0.5 max-sm:hover:shadow-xl max-sm:active:translate-y-0.5 max-sm:active:scale-[0.97]";
                const content = (
                  <>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 transition-colors duration-200 group-hover:bg-primary-900 group-hover:text-secondary-200 dark:bg-night-panel dark:text-ink-soft dark:group-hover:bg-primary-600 dark:group-hover:text-secondary-100 max-sm:h-10 max-sm:w-10 max-sm:rounded-xl max-sm:bg-gradient-to-br max-sm:from-white max-sm:to-secondary-100 max-sm:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_10px_-5px_rgba(15,23,42,0.35)] dark:max-sm:from-night-panel dark:max-sm:to-night-raised">
                      <item.icon
                        className="h-6 w-6 max-sm:h-5 max-sm:w-5"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="min-w-0 max-sm:sr-only">
                      <span className="block text-sm font-semibold text-primary-900 dark:text-ink">
                        {item.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-primary-500 dark:text-ink-muted max-sm:hidden">
                        {item.description}
                      </span>
                    </span>
                  </>
                );

                if (scanUnavailable) {
                  return (
                    <button
                      key={item.path}
                      type="button"
                      disabled
                      aria-label={unavailabilityMessage}
                      title={unavailabilityMessage}
                      className={`${className} cursor-not-allowed opacity-50`}
                    >
                      {content}
                    </button>
                  );
                }

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-label={`${item.title}: ${item.description}`}
                    title={item.title}
                    className={className}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </section>

          <section
            className={`grid gap-3 ${showBirthdayPanel ? "sm:grid-cols-2" : ""}`}
            aria-label="Upcoming birthdays and holidays"
          >
            {showBirthdayPanel && (
              <article className="surface space-y-4 p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-pink-100 text-pink-700 shadow-lg shadow-primary-950/10 ring-1 ring-white/70 dark:from-night-panel dark:to-night-raised dark:text-pink-300">
                    <Cake className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="page-kicker">Coming up</p>
                    <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                      Team birthdays
                    </h2>
                    <p className="text-xs text-primary-500 dark:text-ink-muted">
                      Celebrations in the next 7 days
                    </p>
                  </div>
                </div>
                {birthdayError ? (
                  <p role="status" className="text-sm text-rose-700 dark:text-rose-300">
                    Upcoming birthdays could not be loaded: {birthdayError}
                  </p>
                ) : (
                  <ul className="divide-y divide-primary-100 dark:divide-night-line">
                    {upcomingBirthdays.map((birthday) => (
                      <li
                        key={`${birthday.name}-${birthday.date}`}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <span className="min-w-0 truncate font-medium text-primary-900 dark:text-ink">
                          {birthday.name}
                        </span>
                        <span className="shrink-0 text-right text-primary-500 dark:text-ink-muted">
                          {birthdayCountdown(birthday.daysUntil)} ·{" "}
                          {formatIndiaDateOnly(birthday.date)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            )}

            <article className="surface space-y-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-amber-100 text-amber-700 shadow-lg shadow-primary-950/10 ring-1 ring-white/70 dark:from-night-panel dark:to-night-raised dark:text-amber-300">
                  <CalendarDays className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="page-kicker">Plan ahead</p>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Upcoming holidays
                  </h2>
                  <p className="text-xs text-primary-500 dark:text-ink-muted">
                    Company holidays
                  </p>
                </div>
              </div>
              {upcomingHolidays.length ? (
                <ul className="divide-y divide-primary-100 dark:divide-night-line">
                  {upcomingHolidays.map((holiday) => (
                    <li
                      key={holiday._id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="min-w-0 truncate font-medium text-primary-900 dark:text-ink">
                        {holiday.name}
                      </span>
                      <span className="shrink-0 text-primary-500 dark:text-ink-muted">
                        {formatIndiaDateOnly(holiday.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-primary-50 p-3 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                  No upcoming holidays are scheduled.
                </p>
              )}
            </article>
          </section>

          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-5"
            aria-label="Employee overview"
          >
            <Link
              to="/attendance"
              className="surface flex min-h-32 flex-col justify-between p-4 transition hover:-translate-y-0.5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-panel dark:text-ink-soft">
                <Clock3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs text-primary-500 dark:text-ink-muted">
                  Today
                </span>
                <strong className="mt-1 block font-heading text-lg font-semibold text-primary-950 dark:text-ink">
                  {attendanceStatus}
                </strong>
              </span>
            </Link>
            <Link
              to="/leave/apply"
              className="surface flex min-h-32 flex-col justify-between p-4 transition hover:-translate-y-0.5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-100 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs text-primary-500 dark:text-ink-muted">
                  Available leave
                </span>
                <strong className="mt-1 block font-heading text-lg font-semibold text-primary-950 dark:text-ink">
                  {balances.reduce(
                    (total, balance) => total + balance.remaining,
                    0,
                  )}{" "}
                  days
                </strong>
              </span>
            </Link>
            <article className="surface flex min-h-32 flex-col justify-between p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs text-primary-500 dark:text-ink-muted">
                  Holidays remaining ·{" "}
                  {holidaySummary?.year ?? new Date().getFullYear()}
                </span>
                <strong className="mt-1 block font-heading text-lg font-semibold text-primary-950 dark:text-ink">
                  {holidaySummary?.remainingCount ?? "—"}
                </strong>
              </span>
            </article>
            <article className="surface flex min-h-32 flex-col justify-between p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs text-primary-500 dark:text-ink-muted">
                  Estimated monthly take-home
                </span>
                <strong className="mt-1 block font-heading text-lg font-semibold text-primary-950 dark:text-ink">
                  {estimatedNet === null
                    ? "Not available"
                    : formatRupees(estimatedNet)}
                </strong>
              </span>
            </article>
            <article className="surface flex min-h-32 flex-col justify-between p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-xs text-primary-500 dark:text-ink-muted">
                  Latest net salary
                </span>
                <strong className="mt-1 block font-heading text-lg font-semibold text-primary-950 dark:text-ink">
                  {latestPayslip
                    ? formatRupees(latestPayslip.netSalary)
                    : "No payslip yet"}
                </strong>
              </span>
            </article>
          </section>

          <section className="surface p-5 sm:p-6" aria-label="Scan details">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-secondary-100 text-primary-700 shadow-lg shadow-primary-950/10 ring-1 ring-white/70 dark:from-night-panel dark:to-night-raised dark:text-secondary-200 sm:hidden">
                  <ScanFace className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="page-kicker">Biometric</p>
                  <h2 className="mt-1 font-heading text-2xl font-semibold text-primary-900 dark:text-ink">
                    Scan details
                  </h2>
                </div>
              </div>
              <Link
                to="/attendance"
                className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-900 dark:text-ink-soft dark:hover:text-ink"
              >
                Open scan <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            {recentScans.length ? (
              <ul className="mt-4 divide-y divide-primary-100 dark:divide-night-line">
                {recentScans.map((scan) => (
                  <li
                    key={scan._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-primary-900 dark:text-ink">
                        {formatScanDate(scan.date)}
                      </p>
                      <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                        In {formatClock(scan.punchInTime)} · Out{" "}
                        {formatClock(scan.punchOutTime)} · {scanMethod(scan)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${scanStatusTone(
                        scan.status,
                      )}`}
                    >
                      {scan.status.replace("_", " ")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl bg-primary-50 p-4 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                No attendance scans recorded yet.
              </p>
            )}
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <article className="surface p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-white to-emerald-100 text-emerald-700 shadow-lg shadow-primary-950/10 ring-1 ring-white/70 dark:from-night-panel dark:to-night-raised dark:text-emerald-300 sm:hidden">
                    <CalendarDays className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="page-kicker">Leave</p>
                    <h2 className="mt-1 font-heading text-2xl font-semibold text-primary-900 dark:text-ink">
                      Your balances
                    </h2>
                  </div>
                </div>
                <Link
                  to="/leave/apply"
                  className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-900 dark:text-ink-soft dark:hover:text-ink"
                >
                  Apply <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              {balances.length ? (
                <ul className="mt-4 divide-y divide-primary-100 dark:divide-night-line">
                  {balances.map((balance) => (
                    <li
                      key={balance._id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-primary-900 dark:text-ink">
                          {leaveName(balance)}
                        </span>
                        <span className="text-xs text-primary-500 dark:text-ink-muted">
                          {balance.used} used of {balance.allotted} days
                          {(balance.carryForwarded ?? 0) > 0 &&
                            ` · ${balance.carryForwarded} carried forward`}
                        </span>
                      </span>
                      <strong className="shrink-0 rounded-lg bg-primary-50 px-3 py-1.5 text-sm text-primary-800 dark:bg-night-panel dark:text-ink-soft">
                        {balance.remaining} left
                      </strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-xl bg-primary-50 p-4 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                  No leave balances are available for this year yet.
                </p>
              )}
              <h3 className="mt-5 border-t border-primary-100 pt-4 text-sm font-semibold text-primary-900 dark:border-night-line dark:text-ink">
                Recent leave requests
              </h3>
              {recentLeaves.length ? (
                <ul className="mt-2 space-y-2">
                  {recentLeaves.map((request) => (
                    <li
                      key={request._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/70 px-3 py-2 text-sm dark:bg-night-panel/80"
                    >
                      <span className="text-primary-700 dark:text-ink-soft">
                        {new Date(request.startDate).toLocaleDateString()} –{" "}
                        {new Date(request.endDate).toLocaleDateString()}
                      </span>
                      <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-800 dark:bg-night-panel dark:text-ink-soft">
                        {request.status}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-primary-500 dark:text-ink-muted">
                  Your leave requests will appear here.
                </p>
              )}
            </article>

            <article className="surface p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="hidden sm:block">
                    <p className="page-kicker">Compensation</p>
                    <h2 className="mt-1 font-heading text-2xl font-semibold text-primary-900 dark:text-ink">
                      Salary and payslips
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-expanded={isSalaryExpanded}
                    aria-controls="employee-salary-details"
                    onClick={() =>
                      setIsSalaryExpanded((current) => !current)
                    }
                    className="group flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-white/70 bg-gradient-to-br from-white to-secondary-50 p-3 text-left shadow-lg shadow-primary-950/10 ring-1 ring-primary-100/70 transition duration-200 active:translate-y-0.5 active:scale-[0.99] dark:from-night-panel dark:to-night-raised dark:ring-night-line sm:hidden motion-reduce:transition-none"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-white to-secondary-100 text-secondary-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_10px_-5px_rgba(15,23,42,0.35)] dark:from-night-panel dark:to-night-raised dark:text-secondary-300">
                      <Wallet className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="page-kicker block">Compensation</span>
                      <span className="mt-1 block font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                        Salary and payslips
                      </span>
                      <span className="mt-0.5 block text-xs text-primary-500 dark:text-ink-muted">
                        {isSalaryExpanded ? "Tap to close" : "Tap to view details"}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-primary-600 transition-transform duration-300 dark:text-ink-muted motion-reduce:transition-none ${
                        isSalaryExpanded ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700 dark:bg-night-raised dark:text-secondary-300 sm:flex">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <div
                id="employee-salary-details"
                aria-hidden={isMobileViewport && !isSalaryExpanded}
                inert={isMobileViewport && !isSalaryExpanded}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none sm:grid-rows-[1fr] sm:opacity-100 ${
                  isSalaryExpanded
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden sm:overflow-visible">
                  {salary && (
                    <dl className="mt-4 space-y-3 rounded-xl bg-white/70 p-4 text-sm dark:bg-night-panel/80">
                      <div className="flex justify-between gap-3">
                        <dt className="text-primary-600 dark:text-ink-muted">
                          Monthly gross
                        </dt>
                        <dd className="font-semibold tabular-nums text-primary-900 dark:text-ink">
                          {formatRupees(salary.grossSalary)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-primary-600 dark:text-ink-muted">
                          Estimated deductions
                        </dt>
                        <dd className="font-medium tabular-nums text-primary-900 dark:text-ink">
                          {formatRupees(salaryDeduction)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-primary-600 dark:text-ink-muted">
                          Employer PF contribution
                        </dt>
                        <dd className="font-medium tabular-nums text-primary-900 dark:text-ink">
                          {formatRupees(salary.employerPfContribution ?? 0)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3 border-t border-primary-100 pt-3 dark:border-night-line">
                        <dt className="font-medium text-primary-800 dark:text-ink-soft">
                          Estimated in-hand salary
                        </dt>
                        <dd className="font-semibold tabular-nums text-primary-900 dark:text-ink">
                          {formatRupees(estimatedNet ?? 0)}
                        </dd>
                      </div>
                    </dl>
                  )}
                  {latestPayslip ? (
                    <div className="mt-4 rounded-xl border border-primary-100 p-4 dark:border-night-line">
                      <p className="text-xs text-primary-500 dark:text-ink-muted">
                        Latest payslip · issued{" "}
                        {new Date(latestPayslip.createdAt).toLocaleDateString()}
                      </p>
                      <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
                        In-hand salary
                      </p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-primary-900 dark:text-ink">
                        {formatRupees(latestPayslip.netSalary)}
                      </p>
                      <Button
                        className="mt-3 min-h-11 w-full sm:w-auto"
                        onClick={() => void downloadLatestPayslip()}
                        isLoading={downloadingPayslip}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />{" "}
                        Download PDF
                      </Button>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-primary-50 p-4 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                      No payslip has been issued yet.
                    </p>
                  )}
                  <Link
                    to="/payslips"
                    className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-700 hover:text-primary-900 dark:text-ink-soft dark:hover:text-ink"
                  >
                    All payslips{" "}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
};

export default EmployeeDashboard;
