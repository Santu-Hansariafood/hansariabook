import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Download,
  Clock3,
  DatabaseZap,
  Pencil,
  ScanFace,
  Smartphone,
  TabletSmartphone,
  X,
} from "lucide-react";
import Button from "../../components/ui/Button";
import {
  InputField,
  SelectField,
  TextareaField,
} from "../../components/ui/Field";
import { useAuth } from "../../context/AuthContext";
import Spinner from "../../components/ui/Spinner";
import AttendanceTimeWithPhoto from "../../components/attendance/AttendanceTimeWithPhoto";
import { useToast } from "../../context/ToastContext";
import { useVisibleInterval } from "../../hooks/useVisibleInterval";
import {
  attendanceService,
  type AttendanceTimeUpdate,
} from "../../services/attendanceService";
import { employeeService } from "../../services/employeeService";
import { extractErrorMessage } from "../../utils/errorHandler";
import { downloadMonthlyAttendanceWorkbook } from "../../utils/attendanceSpreadsheet";
import type {
  AttendanceRecord,
  AttendanceSummary as AttendanceSummaryData,
  Employee,
} from "../../types";

const indiaDateParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return {
    year: parts.find((part) => part.type === "year")?.value ?? "",
    month: parts.find((part) => part.type === "month")?.value ?? "",
    day: parts.find((part) => part.type === "day")?.value ?? "",
  };
};
const indiaDateValue = (date: Date) => {
  const { year, month, day } = indiaDateParts(date);
  return `${year}-${month}-${day}`;
};
const indiaMonthValue = (date: Date) => {
  const { year, month } = indiaDateParts(date);
  return `${year}-${month}`;
};
const formatTimeInput = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(value))
    : "";
const formatAttendanceDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
const formatCurrency = (amount: number) =>
  amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const formatDuration = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
const attendanceStatusClass = (status: AttendanceRecord["status"]) =>
  status === "LATE"
    ? "rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
    : "rounded-full bg-primary-100 px-2.5 py-1 text-xs font-medium text-primary-700 dark:bg-night-raised dark:text-ink-soft";
const attendanceStatuses: AttendanceRecord["status"][] = [
  "IN_PROGRESS",
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "LEAVE",
  "WEEK_OFF",
  "HOLIDAY",
];
const getRecordsSignature = (items: AttendanceRecord[]) =>
  items
    .map(
      (record) =>
        `${record._id}:${record.punchInTime ?? ""}:${record.punchOutTime ?? ""}:${record.status}:${record.attendanceReason ?? ""}:${record.punchInSelfieReviewStatus ?? ""}:${record.punchOutSelfieReviewStatus ?? ""}:${record.stationApprovalStatus ?? ""}`,
    )
    .join("|");

const AttendanceSummary = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [date, setDate] = useState(indiaDateValue(new Date()));
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [exportMonth, setExportMonth] = useState(indiaMonthValue(new Date()));
  const [summary, setSummary] = useState<AttendanceSummaryData | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [reviewingSelfie, setReviewingSelfie] = useState<string | null>(null);
  const [approvingStationRecord, setApprovingStationRecord] = useState<
    string | null
  >(null);
  const [isApprovingStationBulk, setIsApprovingStationBulk] = useState(false);
  const [error, setError] = useState("");
  const [editError, setEditError] = useState("");
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(
    null,
  );
  const [editForm, setEditForm] = useState<AttendanceTimeUpdate>({
    punchInTime: null,
    punchOutTime: null,
    status: "IN_PROGRESS",
    fineAmount: 0,
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const attendanceRefreshInProgress = useRef(false);
  const recordsSignature = useRef("");
  const imageUrlsRefreshedAt = useRef(0);
  const attendanceQuery = useRef(`${date}:${page}:${employeeFilter}`);
  attendanceQuery.current = `${date}:${page}:${employeeFilter}`;
  const editableStatuses = attendanceStatuses.filter(
    (status) =>
      !(
        editingRecord?.status === "ABSENT" &&
        status === "PRESENT" &&
        user?.role !== "admin"
      ),
  );

  useEffect(() => {
    let isCurrent = true;
    const loadAttendance = async () => {
      setIsLoading(true);
      try {
        const [summaryResult, recordsResult, employeeItems] =
          await Promise.all([
            attendanceService.getSummary(date),
            attendanceService.getRecords(
              page,
              20,
              date,
              employeeFilter || undefined,
              true,
            ),
            employeeService.getAllPages(),
          ]);
        if (!isCurrent) return;
        setSummary(summaryResult);
        setRecords(recordsResult.items);
        recordsSignature.current = getRecordsSignature(recordsResult.items);
        imageUrlsRefreshedAt.current = Date.now();
        setTotal(recordsResult.pagination.total);
        setTotalPages(recordsResult.pagination.totalPages);
        setEmployees(employeeItems);
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadAttendance();
    return () => {
      isCurrent = false;
    };
  }, [date, employeeFilter, page, refreshKey]);

  const refreshAttendance = useCallback(async () => {
    if (
      document.visibilityState !== "visible" ||
      isLoading ||
      attendanceRefreshInProgress.current
    ) {
      return;
    }
    attendanceRefreshInProgress.current = true;
    const requestedQuery = `${date}:${page}:${employeeFilter}`;
    try {
      const [summaryResult, recordsResult] = await Promise.all([
        attendanceService.getSummary(date),
        attendanceService.getRecords(
          page,
          20,
          date,
          employeeFilter || undefined,
        ),
      ]);
      if (attendanceQuery.current !== requestedQuery) return;
      const signature = getRecordsSignature(recordsResult.items);
      const shouldRefreshImageUrls =
        signature !== recordsSignature.current ||
        Date.now() - imageUrlsRefreshedAt.current >= 45 * 60 * 1000;
      const refreshedRecords = shouldRefreshImageUrls
        ? await attendanceService.getRecords(
            page,
            20,
            date,
            employeeFilter || undefined,
            true,
          )
        : recordsResult;
      if (attendanceQuery.current !== requestedQuery) return;
      recordsSignature.current = getRecordsSignature(refreshedRecords.items);
      if (shouldRefreshImageUrls) imageUrlsRefreshedAt.current = Date.now();
      setSummary(summaryResult);
      setRecords((currentRecords) => {
        const existingById = new Map(
          currentRecords.map((record) => [record._id, record]),
        );
        return refreshedRecords.items.map((record) => {
          if (shouldRefreshImageUrls) return record;
          const existing = existingById.get(record._id);
          return {
            ...record,
            punchInFaceImageUrl: existing?.punchInFaceImageUrl,
            punchOutFaceImageUrl: existing?.punchOutFaceImageUrl,
          };
        });
      });
      setTotal(refreshedRecords.pagination.total);
      setTotalPages(refreshedRecords.pagination.totalPages);
      setError("");
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      attendanceRefreshInProgress.current = false;
    }
  }, [date, employeeFilter, isLoading, page]);

  useVisibleInterval(() => {
    void refreshAttendance();
  }, 30_000);

  const metrics = [
    {
      label: "Employees",
      value: Number(summary?.totalEmployees ?? 0),
      color: "text-primary-900 dark:text-ink",
      icon: CalendarDays,
    },
    {
      label: "Mobile punches",
      value: Number(summary?.mobilePunches ?? 0),
      color: "text-emerald-700 dark:text-emerald-300",
      icon: Smartphone,
    },
    {
      label: "Office punches",
      value: Number(summary?.officePunches ?? 0),
      color: "text-cyan-700 dark:text-cyan-300",
      icon: TabletSmartphone,
    },
    {
      label: "Face punches",
      value: Number(summary?.facePunches ?? 0),
      color: "text-primary-700 dark:text-ink-soft",
      icon: ScanFace,
    },
    {
      label: "Selfie punches",
      value: Number(summary?.selfiePunches ?? 0),
      color: "text-amber-700 dark:text-amber-300",
      icon: Camera,
    },
    {
      label: "Present",
      value: Number(summary?.present ?? 0),
      color: "text-emerald-700 dark:text-emerald-300",
      icon: Clock3,
    },
    {
      label: "Absent / unmarked",
      value: Number(summary?.absent ?? 0),
      color: "text-primary-700 dark:text-ink-soft",
      icon: DatabaseZap,
    },
  ];
  const pageCount = Math.max(totalPages, Math.ceil(total / 20), 1);

  const recordRows = records.map((record) => {
    const employee = employees.find((item) => item._id === record.employeeId);
    const sources = [record.punchInSource, record.punchOutSource];
    const deviceLabel = sources.includes("selfie")
      ? "Selfie review"
      : sources.includes("face")
        ? "Face"
        : sources.includes("office")
          ? "Office"
          : sources.includes("manual")
              ? "Station"
            : "Mobile";
    const punchIn = record.punchInTime
      ? new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "numeric",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date(record.punchInTime))
      : "—";
    const punchOut = record.punchOutTime
      ? new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "numeric",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date(record.punchOutTime))
      : "—";
    return { record, employee, deviceLabel, punchIn, punchOut };
  });

  const startEditing = (record: AttendanceRecord) => {
    setEditingRecord(record);
    setEditError("");
    setEditForm({
      punchInTime: formatTimeInput(record.punchInTime) || null,
      punchOutTime: formatTimeInput(record.punchOutTime) || null,
      status: record.status,
      fineAmount: record.fineAmount ?? 0,
      reason: "",
    });
  };

  const saveAttendanceEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingRecord) return;
    setIsSaving(true);
    setEditError("");
    try {
      await attendanceService.update(editingRecord._id, editForm);
      setEditingRecord(null);
      setRefreshKey((current) => current + 1);
      showToast(
        editingRecord.status === "ABSENT" &&
          editingRecord.missedPunchOutAutoAbsent &&
          editForm.status === "PRESENT"
          ? "Attendance corrected and paid leave restored."
          : "Attendance record updated.",
        "success",
      );
    } catch (saveError) {
      setEditError(extractErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const markSelfieReviewed = async (
    recordId: string,
    punchSide: "punchIn" | "punchOut",
  ) => {
    const reviewKey = `${recordId}:${punchSide}`;
    setReviewingSelfie(reviewKey);
    setError("");
    try {
      const updatedRecord = await attendanceService.reviewSelfie(
        recordId,
        punchSide,
      );
      const updatedRecords = records.map((record) =>
        record._id === recordId ? updatedRecord : record,
      );
      setRecords(updatedRecords);
      recordsSignature.current = getRecordsSignature(updatedRecords);
      showToast("Selfie marked as reviewed.", "success");
    } catch (reviewError) {
      setError(extractErrorMessage(reviewError));
    } finally {
      setReviewingSelfie(null);
    }
  };

  const approveStationEntry = async (recordId: string) => {
    setApprovingStationRecord(recordId);
    setError("");
    try {
      const updatedRecord =
        await attendanceService.approveStationRecord(recordId);
      const updatedRecords = records.map((record) =>
        record._id === recordId ? updatedRecord : record,
      );
      setRecords(updatedRecords);
      recordsSignature.current = getRecordsSignature(updatedRecords);
      showToast("Station attendance approved.", "success");
    } catch (approveError) {
      setError(extractErrorMessage(approveError));
    } finally {
      setApprovingStationRecord(null);
    }
  };

  const approveStationEntriesForDate = async () => {
    const employee = employees.find((item) => item._id === employeeFilter);
    const scope = employee
      ? `${date} for ${employee.name} (${employee.employeeCode})`
      : date;
    if (
      !window.confirm(
        `Approve all pending station attendance entries for ${scope}?`,
      )
    ) {
      return;
    }
    setIsApprovingStationBulk(true);
    setError("");
    try {
      const approvedCount =
        await attendanceService.approveStationRecordsForDate(
          date,
          employeeFilter || undefined,
        );
      showToast(
        `${approvedCount} station attendance entr${approvedCount === 1 ? "y" : "ies"} approved.`,
        approvedCount ? "success" : "info",
      );
      setRefreshKey((current) => current + 1);
    } catch (approveError) {
      setError(extractErrorMessage(approveError));
    } finally {
      setIsApprovingStationBulk(false);
    }
  };

  const renderSelfieReview = (
    record: AttendanceRecord,
    punchSide: "punchIn" | "punchOut",
    hasImage: boolean,
  ) => {
    const reviewStatus =
      punchSide === "punchIn"
        ? record.punchInSelfieReviewStatus
        : record.punchOutSelfieReviewStatus;
    const reviewKey = `${record._id}:${punchSide}`;
    if (reviewStatus !== "PENDING" && reviewStatus !== "REVIEWED") {
      return null;
    }
    return (
      <div key={punchSide} className="flex flex-col items-start gap-1">
        {reviewStatus === "PENDING" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Pending review
            </span>
            {hasImage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={reviewingSelfie === reviewKey}
                disabled={
                  Boolean(reviewingSelfie) || record.attendanceLocked
                }
                onClick={() =>
                  void markSelfieReviewed(record._id, punchSide)
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark reviewed
              </Button>
            )}
          </div>
        )}
        {reviewStatus === "REVIEWED" && (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Reviewed
          </span>
        )}
      </div>
    );
  };

  const downloadAttendance = async () => {
    const [yearText, monthText] = exportMonth.split("-");
    const month = Number(monthText);
    const year = Number(yearText);
    setIsExporting(true);
    setError("");
    try {
      const rows = await attendanceService.getMonthlyReport(month, year);
      await downloadMonthlyAttendanceWorkbook(rows, month, year);
      showToast(
        `Downloaded ${rows.length.toLocaleString()} attendance rows for ${exportMonth}.`,
        "success",
      );
    } catch (downloadError) {
      setError(extractErrorMessage(downloadError));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">Daily operations</p>
          <h1 className="page-title">Attendance</h1>
          <p className="page-subtitle">
            Review and edit daily attendance, check selfie punches, or download
            a monthly Excel register.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1fr)_minmax(180px,1.2fr)_minmax(150px,1fr)_auto]">
          <InputField
            label="Attendance date"
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setPage(1);
            }}
          />
          <SelectField
            label="Employee filter"
            value={employeeFilter}
            onChange={(event) => {
              setEmployeeFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All employees</option>
            {employees.map((employee) => (
              <option key={employee._id} value={employee._id}>
                {employee.name} · {employee.employeeCode}
              </option>
            ))}
          </SelectField>
          <InputField
            label="Export month"
            type="month"
            value={exportMonth}
            onChange={(event) => setExportMonth(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => void downloadAttendance()}
            isLoading={isExporting}
            disabled={!exportMonth}
            className="self-end"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Excel
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <section
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
        aria-label="Attendance summary"
      >
        {metrics.map(({ label, value, color, icon: Icon }) => (
          <article key={label} className="surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm text-primary-500 dark:text-ink-muted">
                {label}
              </p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 dark:bg-night-panel text-primary-700 dark:text-ink-soft">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${color}`}>
              {isLoading && !summary ? "—" : value.toLocaleString()}
            </p>
          </article>
        ))}
      </section>

      <section className="surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-primary-900 dark:text-ink">
            Station approvals
          </h2>
          <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
            Approve all pending station entries for {date}
            {employeeFilter
              ? ` for ${employees.find((item) => item._id === employeeFilter)?.name ?? "the selected employee"}`
              : " across employees"}
            .
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          isLoading={isApprovingStationBulk}
          disabled={isLoading || isApprovingStationBulk}
          onClick={() => void approveStationEntriesForDate()}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Approve all pending
        </Button>
      </section>

      <section className="surface">
        <div className="border-b border-primary-100 px-5 py-4 dark:border-night-line">
          <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
            Attendance records
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            {total.toLocaleString()} records for{" "}
            {new Date(`${date}T00:00:00`).toLocaleDateString()}
          </p>
        </div>
        {isLoading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading attendance...
          </div>
        ) : records.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CalendarDays className="mx-auto h-8 w-8 text-primary-300 dark:text-ink-faint" />
            <h3 className="mt-3 text-sm font-semibold text-primary-900 dark:text-ink">
              No attendance records
            </h3>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              No punches have been recorded for this date.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop and tablet: full table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1120px] text-left text-sm">
                <thead className="bg-primary-50 text-xs uppercase text-primary-500 dark:bg-night-raised dark:text-ink-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Employee</th>
                    <th className="px-5 py-3 font-medium">Punch in</th>
                    <th className="px-5 py-3 font-medium">Punch out</th>
                    <th className="px-5 py-3 font-medium">Fine</th>
                    <th className="px-5 py-3 font-medium">Overtime</th>
                    <th className="px-5 py-3 font-medium">Device</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-100 dark:divide-night-line">
                  {recordRows.map(
                    ({ record, employee, deviceLabel, punchIn, punchOut }) => (
                      <tr key={record._id}>
                        <td className="px-5 py-4">
                          <p className="font-medium text-primary-900 dark:text-ink">
                            {employee?.name ??
                              `Employee ${record.employeeId.slice(-6)}`}
                          </p>
                          <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                            {employee?.employeeCode ?? record.employeeId}
                          </p>
                        </td>
                        <td className="px-5 py-4 tabular-nums text-primary-700 dark:text-ink-soft">
                          <div className="flex flex-col items-start">
                            <AttendanceTimeWithPhoto
                              time={punchIn}
                              imageUrl={record.punchInFaceImageUrl}
                              imageLabel="Punch-in photo"
                            />
                            {renderSelfieReview(
                              record,
                              "punchIn",
                              Boolean(record.punchInFaceImageUrl),
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 tabular-nums text-primary-700 dark:text-ink-soft">
                          <div className="flex flex-col items-start">
                            <AttendanceTimeWithPhoto
                              time={punchOut}
                              imageUrl={record.punchOutFaceImageUrl}
                              imageLabel="Punch-out photo"
                            />
                            {renderSelfieReview(
                              record,
                              "punchOut",
                              Boolean(record.punchOutFaceImageUrl),
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 tabular-nums text-primary-700 dark:text-ink-soft">
                          {formatCurrency(record.fineAmount ?? 0)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 tabular-nums text-primary-700 dark:text-ink-soft">
                          {formatDuration(record.overtimeMinutes ?? 0)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col items-start gap-2">
                            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                              {deviceLabel}
                            </span>
                            {record.stationApprovalStatus === "PENDING" && (
                              <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                                Pending station approval
                              </span>
                            )}
                            {record.stationApprovalStatus === "APPROVED" && (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                Station approved
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={attendanceStatusClass(record.status)}>
                            {record.status === "LATE"
                              ? "LATE · WARNING"
                              : record.status.replace("_", " ")}
                          </span>
                          {record.attendanceReason && (
                            <span className="mt-1 block max-w-56 text-xs text-primary-500 dark:text-ink-muted">
                              {record.attendanceReason}
                            </span>
                          )}
                          {record.attendanceLocked && (
                            <span className="mt-1 block text-xs font-medium text-amber-700 dark:text-amber-300">
                              Attendance locked
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col items-start gap-2">
                            {record.stationApprovalStatus === "PENDING" && (
                              <Button
                                type="button"
                                size="sm"
                                isLoading={approvingStationRecord === record._id}
                                disabled={
                                  Boolean(approvingStationRecord) ||
                                  record.attendanceLocked
                                }
                                onClick={() =>
                                  void approveStationEntry(record._id)
                                }
                              >
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Approve
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={record.attendanceLocked}
                              onClick={() => startEditing(record)}
                            >
                              <Pencil
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Edit
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile: one card per record */}
            <ul className="divide-y divide-primary-100 dark:divide-night-line md:hidden">
              {recordRows.map(
                ({ record, employee, deviceLabel, punchIn, punchOut }) => (
                  <li key={record._id} className="px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-primary-900 dark:text-ink">
                          {employee?.name ??
                            `Employee ${record.employeeId.slice(-6)}`}
                        </p>
                        <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                          {employee?.employeeCode ?? record.employeeId}
                        </p>
                      </div>
                      <span className={`shrink-0 ${attendanceStatusClass(record.status)}`}>
                        {record.status === "LATE"
                          ? "LATE · WARNING"
                          : record.status.replace("_", " ")}
                      </span>
                    </div>
                    {record.attendanceReason && (
                      <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
                        {record.attendanceReason}
                      </p>
                    )}
                    {record.attendanceLocked && (
                      <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                        Attendance locked for payroll
                      </p>
                    )}
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-primary-500 dark:text-ink-muted">
                          Punch in
                        </dt>
                        <dd className="mt-0.5 flex flex-col items-start tabular-nums text-primary-800 dark:text-ink-soft">
                          <AttendanceTimeWithPhoto
                            time={punchIn}
                            imageUrl={record.punchInFaceImageUrl}
                            imageLabel="Punch-in photo"
                          />
                          {renderSelfieReview(
                            record,
                            "punchIn",
                            Boolean(record.punchInFaceImageUrl),
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-primary-500 dark:text-ink-muted">
                          Punch out
                        </dt>
                        <dd className="mt-0.5 flex flex-col items-start tabular-nums text-primary-800 dark:text-ink-soft">
                          <AttendanceTimeWithPhoto
                            time={punchOut}
                            imageUrl={record.punchOutFaceImageUrl}
                            imageLabel="Punch-out photo"
                          />
                          {renderSelfieReview(
                            record,
                            "punchOut",
                            Boolean(record.punchOutFaceImageUrl),
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-primary-500 dark:text-ink-muted">
                          Fine
                        </dt>
                        <dd className="mt-0.5 tabular-nums text-primary-800 dark:text-ink-soft">
                          {formatCurrency(record.fineAmount ?? 0)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-primary-500 dark:text-ink-muted">
                          Overtime
                        </dt>
                        <dd className="mt-0.5 tabular-nums text-primary-800 dark:text-ink-soft">
                          {formatDuration(record.overtimeMinutes ?? 0)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-primary-500 dark:text-ink-muted">
                          Device
                        </dt>
                        <dd className="mt-0.5">
                          <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                            {deviceLabel}
                          </span>
                          {record.stationApprovalStatus === "PENDING" && (
                            <span className="mt-1 block text-xs font-medium text-amber-700 dark:text-amber-300">
                              Pending station approval
                            </span>
                          )}
                          {record.stationApprovalStatus === "APPROVED" && (
                            <span className="mt-1 block text-xs font-medium text-emerald-700 dark:text-emerald-300">
                              Station approved
                            </span>
                          )}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {record.stationApprovalStatus === "PENDING" && (
                        <Button
                          type="button"
                          size="sm"
                          isLoading={approvingStationRecord === record._id}
                          disabled={
                            Boolean(approvingStationRecord) ||
                            record.attendanceLocked
                          }
                          onClick={() => void approveStationEntry(record._id)}
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Approve
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={record.attendanceLocked}
                        onClick={() => startEditing(record)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit attendance
                      </Button>
                    </div>
                  </li>
                ),
              )}
            </ul>
          </>
        )}
        <footer className="flex items-center justify-between gap-3 border-t border-primary-100 px-4 py-3 text-sm text-primary-500 dark:border-night-line dark:text-ink-muted">
          <span>
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pageCount || isLoading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </footer>
      </section>

      {editingRecord && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="attendance-edit-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-night-panel"
          >
            <header className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="attendance-edit-title"
                  className="font-heading text-xl font-semibold text-primary-900 dark:text-ink"
                >
                  Edit attendance
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  {employees.find(
                    (employee) => employee._id === editingRecord.employeeId,
                  )?.name ?? "Employee"}{" "}
                  · {formatAttendanceDate(editingRecord.date)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close attendance editor"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg p-2 text-primary-500 hover:bg-primary-50 dark:text-ink-muted dark:hover:bg-night-raised"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <form className="mt-5 space-y-4" onSubmit={saveAttendanceEdit}>
              {editError && (
                <div role="alert" className="alert-error">
                  {editError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  label="Punch-in time"
                  type="time"
                  value={editForm.punchInTime ?? ""}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      punchInTime: event.target.value || null,
                    }))
                  }
                />
                <InputField
                  label="Punch-out time"
                  type="time"
                  value={editForm.punchOutTime ?? ""}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      punchOutTime: event.target.value || null,
                    }))
                  }
                />
                <SelectField
                  label="Attendance status"
                  value={editForm.status}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      status: event.target
                        .value as AttendanceTimeUpdate["status"],
                    }))
                  }
                >
                  {editableStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status.replace("_", " ")}
                    </option>
                  ))}
                </SelectField>
                {editingRecord.status === "ABSENT" &&
                  editForm.status === "PRESENT" && (
                    <TextareaField
                      label="Reason for correcting absent to present"
                      value={editForm.reason ?? ""}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          reason: event.target.value,
                        }))
                      }
                      maxLength={1000}
                      rows={3}
                      required
                    />
                  )}
                <InputField
                  label="Fine amount (INR)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editForm.fineAmount}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      fineAmount: Number(event.target.value),
                    }))
                  }
                />
              </div>
              <p className="text-xs leading-5 text-primary-500 dark:text-ink-muted">
                Fine is entered manually. Overtime is calculated only for time
                worked before the employee’s assigned shift starts.
              </p>
              <div className="flex justify-end gap-3 border-t border-primary-100 pt-4 dark:border-night-line">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingRecord(null)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button type="submit" isLoading={isSaving}>
                  Save attendance
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

export default AttendanceSummary;
