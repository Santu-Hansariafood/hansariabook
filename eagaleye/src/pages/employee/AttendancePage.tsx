import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import AttendanceTimeWithPhoto from "../../components/attendance/AttendanceTimeWithPhoto";
import Spinner from "../../components/ui/Spinner";
import { attendanceService } from "../../services/attendanceService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { AttendanceRecord } from "../../types";
import PunchInOut from "./PunchInOut";

const getIndiaMonthValue = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
};

const AttendancePage = () => {
  const { user } = useAuth();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    getIndiaMonthValue(new Date()),
  );
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const loadHistory = async () => {
      setIsLoadingHistory(true);
      if (!/^\d{4}-\d{2}$/.test(selectedMonth)) {
        setHistoryError("Select a valid attendance month.");
        setRecords([]);
        setIsLoadingHistory(false);
        return;
      }
      const [year, month] = selectedMonth.split("-").map(Number);
      try {
        const result = await attendanceService.getRecords(
          1,
          31,
          undefined,
          undefined,
          true,
          month,
          year,
        );
        if (isCurrent) {
          setRecords(result.items);
          setHistoryError("");
        }
      } catch (error) {
        if (isCurrent) setHistoryError(extractErrorMessage(error));
      } finally {
        if (isCurrent) setIsLoadingHistory(false);
      }
    };
    const refreshHistory = () => void loadHistory();
    void loadHistory();
    window.addEventListener("attendance:record-updated", refreshHistory);
    return () => {
      isCurrent = false;
      window.removeEventListener("attendance:record-updated", refreshHistory);
    };
  }, [selectedMonth]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        to="/dashboard"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary-700 hover:text-primary-900 dark:text-ink-soft dark:hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Employee home
      </Link>
      <header>
        <p className="page-kicker">Time and attendance</p>
        <h1 className="page-title">Attendance</h1>
        <p className="page-subtitle">
          Verify with your enrolled face to punch in or punch out.
        </p>
      </header>
      {user?.employeeId ? (
        <PunchInOut employeeId={user.employeeId} />
      ) : (
        <div className="alert-error" role="alert">
          Your login is not linked to an employee profile. Contact HR to enable
          attendance.
        </div>
      )}
      {user?.employeeId && (
        <section className="surface" aria-labelledby="attendance-history-title">
          <div className="border-b border-primary-100 px-5 py-4 dark:border-night-line">
            <h2
              id="attendance-history-title"
              className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
            >
              Monthly attendance
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              Review this month&apos;s punches. Select a punch time to view its
              verification photo.
            </p>
          </div>
          <div className="px-5 py-4">
            <label className="block max-w-xs text-sm font-medium text-primary-700 dark:text-ink-soft">
              Attendance month
              <input
                className="field mt-1"
                type="month"
                value={selectedMonth}
                max={getIndiaMonthValue(new Date())}
                onChange={(event) => setSelectedMonth(event.target.value)}
              />
            </label>
          </div>
          {historyError && (
            <div className="m-4 alert-error" role="alert">
              {historyError}
            </div>
          )}
          {isLoadingHistory ? (
            <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
              <Spinner /> Loading attendance history...
            </div>
          ) : records.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-primary-500 dark:text-ink-muted">
              <CalendarDays className="mx-auto h-7 w-7 text-primary-300 dark:text-ink-faint" />
              <p className="mt-2">No attendance records for this month.</p>
            </div>
          ) : (
            <ul className="divide-y divide-primary-100 dark:divide-night-line">
              {records.map((record) => (
                <li
                  key={record._id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-primary-900 dark:text-ink">
                      {new Date(record.date).toLocaleDateString()}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-primary-500 dark:text-ink-muted">
                      <span>In</span>
                      <AttendanceTimeWithPhoto
                        time={
                          record.punchInTime
                            ? new Date(record.punchInTime).toLocaleTimeString(
                                [],
                                { hour: "numeric", minute: "2-digit" },
                              )
                            : "—"
                        }
                        imageUrl={record.punchInFaceImageUrl}
                        imageLabel="Punch-in photo"
                      />
                      <span>· Out</span>
                      <AttendanceTimeWithPhoto
                        time={
                          record.punchOutTime
                            ? new Date(record.punchOutTime).toLocaleTimeString(
                                [],
                                { hour: "numeric", minute: "2-digit" },
                              )
                            : "—"
                        }
                        imageUrl={record.punchOutFaceImageUrl}
                        imageLabel="Punch-out photo"
                      />
                      <span>· {record.status.replace("_", " ")}</span>
                      {record.attendanceLocked && (
                        <span className="font-medium text-amber-700 dark:text-amber-300">
                          · Locked for payroll
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};

export default AttendancePage;
