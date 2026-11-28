import { useEffect, useState } from "react";
import { Check, Clock3, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { overtimeTimesheetService } from "../../services/overtimeTimesheetService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { OvertimeTimesheet } from "../../types";

const pageSize = 20;
const formatDuration = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
const formatWorkDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const OvertimeApprovals = () => {
  const { showToast } = useToast();
  const [timesheets, setTimesheets] = useState<OvertimeTimesheet[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const loadTimesheets = async () => {
      setIsLoading(true);
      try {
        const result = await overtimeTimesheetService.getPending(
          page,
          pageSize,
        );
        if (!isCurrent) return;
        setTimesheets(result.items);
        setTotal(result.pagination.total);
        setTotalPages(result.pagination.totalPages);
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadTimesheets();
    return () => {
      isCurrent = false;
    };
  }, [page, reloadKey]);

  const review = async (
    timesheet: OvertimeTimesheet,
    status: "APPROVED" | "REJECTED",
  ) => {
    setSavingId(timesheet._id);
    setError("");
    try {
      await overtimeTimesheetService.review(timesheet._id, status);
      showToast(
        status === "APPROVED"
          ? "Overtime timesheet approved."
          : "Overtime timesheet rejected.",
        "success",
      );
      setReloadKey((current) => current + 1);
    } catch (reviewError) {
      setError(extractErrorMessage(reviewError));
    } finally {
      setSavingId("");
    }
  };

  const pageCount = Math.max(totalPages, Math.ceil(total / pageSize), 1);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">Team requests</p>
          <h1 className="page-title">Overtime approvals</h1>
          <p className="page-subtitle">
            Review employee-submitted extra hours. Include approved time in the
            monthly payroll Excel register.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-primary-500 dark:text-ink-muted">
          <Clock3 className="h-4 w-4" aria-hidden="true" /> {total} awaiting
          review
        </div>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
          <Spinner /> Loading overtime timesheets...
        </div>
      ) : timesheets.length === 0 ? (
        <Card className="py-12 text-center">
          <Clock3
            className="mx-auto h-8 w-8 text-primary-300 dark:text-ink-faint"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-sm font-semibold text-primary-900 dark:text-ink">
            No overtime awaiting approval
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            New employee submissions will appear here.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {timesheets.map((timesheet) => {
            const employee =
              typeof timesheet.employeeId === "string"
                ? null
                : timesheet.employeeId;
            return (
              <Card key={timesheet._id} className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                      {employee?.name ?? "Employee"}
                    </h2>
                    <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                      {employee?.employeeCode ?? "Employee record"} ·{" "}
                      {formatWorkDate(timesheet.workDate)}
                    </p>
                  </div>
                  <p className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    Pending · {formatDuration(timesheet.totalMinutes)}
                  </p>
                </div>

                <ul className="divide-y divide-primary-100 rounded-xl border border-primary-100 px-4 dark:divide-night-line dark:border-night-line">
                  {timesheet.entries.map((entry) => (
                    <li
                      key={entry._id}
                      className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="font-medium tabular-nums text-primary-800 dark:text-ink-soft">
                        {entry.startTime}–{entry.endTime} ·{" "}
                        {formatDuration(entry.minutes)}
                      </span>
                      <span className="text-primary-500 dark:text-ink-muted">
                        {entry.description}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => void review(timesheet, "REJECTED")}
                    isLoading={savingId === timesheet._id}
                    disabled={Boolean(savingId && savingId !== timesheet._id)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" /> Reject
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void review(timesheet, "APPROVED")}
                    isLoading={savingId === timesheet._id}
                    disabled={Boolean(savingId && savingId !== timesheet._id)}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" /> Approve
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <footer className="flex items-center justify-between gap-3 text-sm text-primary-500 dark:text-ink-muted">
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
    </div>
  );
};

export default OvertimeApprovals;
