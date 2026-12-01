import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import Button from "../../components/ui/Button";
import { InputField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { attendanceService } from "../../services/attendanceService";
import { employeeService } from "../../services/employeeService";
import { extractErrorMessage } from "../../utils/errorHandler";
import PunchInOut from "../employee/PunchInOut";
import type { Employee } from "../../types";

const getIndiaDateValue = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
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

const AttendanceKiosk = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState(() => getIndiaDateValue(new Date()));
  const [existingRecord, setExistingRecord] = useState<
    Awaited<ReturnType<typeof attendanceService.getTodayRecord>>
  >(null);
  const [punchInTime, setPunchInTime] = useState("");
  const [punchOutTime, setPunchOutTime] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isEntryLoading, setIsEntryLoading] = useState(false);
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [error, setError] = useState("");
  const [entryError, setEntryError] = useState("");
  const today = getIndiaDateValue(new Date());
  const isToday = date === today;

  useEffect(() => {
    if (user?.role !== "admin" && user?.role !== "hr") {
      setIsLoading(false);
      return;
    }
    let isCurrent = true;
    employeeService
      .getAllPages()
      .then((result) => {
        if (!isCurrent) return;
        const activeEmployees = result.filter((employee) => employee.isActive);
        setEmployees(activeEmployees);
        setSelectedEmployeeId(activeEmployees[0]?._id ?? "");
      })
      .catch((loadError) => {
        if (isCurrent) setError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [user?.role]);

  useEffect(() => {
    if (isToday || !selectedEmployeeId) {
      setIsEntryLoading(false);
      setExistingRecord(null);
      setPunchInTime("");
      setPunchOutTime("");
      setEntryError("");
      return;
    }
    let isCurrent = true;
    setIsEntryLoading(true);
    setEntryError("");
    setExistingRecord(null);
    setPunchInTime("");
    setPunchOutTime("");
    attendanceService
      .getRecords(1, 1, date, selectedEmployeeId)
      .then(({ items }) => {
        if (!isCurrent) return;
        const record = items[0] ?? null;
        setExistingRecord(record);
        setPunchInTime(formatTimeInput(record?.punchInTime));
        setPunchOutTime(formatTimeInput(record?.punchOutTime));
      })
      .catch((loadError) => {
        if (isCurrent) setEntryError(extractErrorMessage(loadError));
      })
      .finally(() => {
        if (isCurrent) setIsEntryLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [date, isToday, selectedEmployeeId]);

  if (user?.role !== "admin" && user?.role !== "hr") {
    return (
      <div className="alert-error" role="alert">
        This attendance station is for admin and HR accounts.
      </div>
    );
  }

  const filteredEmployees = employees.filter((employee) =>
    `${employee.name} ${employee.employeeCode} ${employee.mobile}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const selectedEmployee = employees.find(
    (employee) => employee._id === selectedEmployeeId,
  );
  const existingEntryHasOtherSource = Boolean(
    existingRecord &&
      [existingRecord.punchInSource, existingRecord.punchOutSource].some(
        (source) => source && source !== "manual",
      ),
  );

  const savePastAttendance = async () => {
    if (!selectedEmployeeId || !punchInTime || isToday) return;
    setIsSavingEntry(true);
    setEntryError("");
    try {
      const record = await attendanceService.saveStationEntry(
        selectedEmployeeId,
        date,
        punchInTime,
        punchOutTime,
      );
      setExistingRecord(record);
      showToast("Station entry saved and sent for admin approval.", "success");
    } catch (saveError) {
      setEntryError(extractErrorMessage(saveError));
    } finally {
      setIsSavingEntry(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="page-kicker">Shared device</p>
        <h1 className="page-title">Attendance station</h1>
        <p className="page-subtitle">
          Select an employee and attendance date. Past station entries are
          submitted for admin approval.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <section
        className="surface p-4 sm:p-5"
        aria-label="Choose employee for attendance"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(220px,.8fr)_minmax(170px,.5fr)] sm:items-end">
          <label className="relative block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Find employee
            <Search
              className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-primary-400 dark:text-ink-faint"
              aria-hidden="true"
            />
            <input
              className="field pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, employee code, or mobile"
            />
          </label>
          <label className="block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Employee
            <select
              className="field"
              value={selectedEmployeeId}
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
              disabled={isLoading || !filteredEmployees.length}
            >
              <option value="">Select employee</option>
              {filteredEmployees.map((employee) => (
                <option key={employee._id} value={employee._id}>
                  {employee.name} · {employee.employeeCode}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-primary-700 dark:text-ink-soft">
            Attendance date
            <input
              className="field"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
        </div>
        {isLoading && (
          <div className="mt-5 flex items-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading employees...
          </div>
        )}
        {!isLoading && employees.length === 0 && (
          <p className="mt-4 text-sm text-primary-500 dark:text-ink-muted">
            No active employees are available for attendance.
          </p>
        )}
        {!isLoading && employees.length > 0 && !filteredEmployees.length && (
          <p className="mt-4 text-sm text-primary-500 dark:text-ink-muted">
            No employees match that search.
          </p>
        )}
      </section>

      {selectedEmployee && isToday ? (
        <PunchInOut
          key={`${selectedEmployee._id}:${date}`}
          employeeId={selectedEmployee._id}
          allowFace={false}
        />
      ) : selectedEmployee ? (
        <section className="surface space-y-4 p-4 sm:p-5">
          <p className="text-sm text-primary-600 dark:text-ink-muted">
            Selected:{" "}
            <strong className="font-semibold text-primary-900 dark:text-ink">
              {selectedEmployee.name}
            </strong>{" "}
            · {selectedEmployee.employeeCode} · {date}
          </p>
          {entryError && (
            <div role="alert" className="alert-error">
              {entryError}
            </div>
          )}
          {isEntryLoading ? (
            <div className="flex items-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
              <Spinner /> Loading this employee's attendance...
            </div>
          ) : existingEntryHasOtherSource ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              This employee already has attendance from another source for this
              date. It cannot be changed from the station.
            </p>
          ) : (
            <>
              {existingRecord && (
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                  Existing station entry:{" "}
                  {existingRecord.stationApprovalStatus === "APPROVED"
                    ? "Approved (saving changes will require approval again)"
                    : existingRecord.stationApprovalStatus === "PENDING"
                      ? "Pending admin approval"
                      : "Not awaiting approval"}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <InputField
                  label="Punch-in time"
                  type="time"
                  value={punchInTime}
                  onChange={(event) => setPunchInTime(event.target.value)}
                  required
                />
                <InputField
                  label="Punch-out time (optional)"
                  type="time"
                  value={punchOutTime}
                  onChange={(event) => setPunchOutTime(event.target.value)}
                />
              </div>
              <Button
                type="button"
                isLoading={isSavingEntry}
                disabled={!punchInTime || isSavingEntry}
                onClick={() => void savePastAttendance()}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Save for admin approval
              </Button>
            </>
          )}
        </section>
      ) : (
        !isLoading && (
          <div className="surface border-dashed px-5 py-10 text-center text-sm text-primary-500 dark:text-ink-muted">
            Select an employee to record attendance.
          </div>
        )
      )}
    </div>
  );
};

export default AttendanceKiosk;
