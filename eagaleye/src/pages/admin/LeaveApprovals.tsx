import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Check, Clock3, Pencil, Search, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { employeeService } from "../../services/employeeService";
import {
  leaveService,
  type LeaveTypeOption,
} from "../../services/leaveService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Employee, LeaveRequest } from "../../types";

type ReviewAction = "APPROVED" | "REJECTED";
type StatusFilter = "ALL" | LeaveRequest["status"];

const statusStyles: Record<LeaveRequest["status"], string> = {
  PENDING:
    "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200",
  APPROVED:
    "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200",
  REJECTED: "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200",
  CANCELLED:
    "bg-primary-100 dark:bg-night-raised text-primary-600 dark:text-ink-muted",
};

const LeaveApprovals = () => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveTypeOption[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("PENDING");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [decision, setDecision] = useState<{
    request: LeaveRequest;
    action: ReviewAction;
  } | null>(null);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    const loadRequests = async () => {
      setIsLoading(true);
      try {
        const [requestResult, employeeItems, types] = await Promise.all([
          leaveService.getAll(page, 20, filter === "ALL" ? undefined : filter),
          employeeService.getAllPages(),
          leaveService.getTypes(),
        ]);
        if (!isCurrent) return;
        setRequests(requestResult.items);
        setTotal(requestResult.pagination.total);
        setTotalPages(requestResult.pagination.totalPages);
        setEmployees(employeeItems);
        setLeaveTypes(types);
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadRequests();
    return () => {
      isCurrent = false;
    };
  }, [filter, page, reloadKey]);

  const visibleRequests = useMemo(
    () =>
      requests.filter((request) => {
        const employee = employees.find(
          (item) => item._id === request.employeeId,
        );
        const leaveType = leaveTypes.find(
          (item) => item._id === request.leaveTypeId,
        );
        const searchText =
          `${employee?.name ?? ""} ${employee?.employeeCode ?? ""} ${leaveType?.name ?? ""} ${request.reason ?? ""}`.toLowerCase();
        return searchText.includes(search.toLowerCase());
      }),
    [employees, leaveTypes, requests, search],
  );

  const handleDecision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!decision) return;
    setSavingId(decision.request._id);
    setError("");
    try {
      if (decision.action === "APPROVED")
        await leaveService.approve(decision.request._id);
      else
        await leaveService.reject(
          decision.request._id,
          remarks.trim() || undefined,
        );
      showToast(
        decision.action === "APPROVED"
          ? "Leave request approved."
          : "Leave request rejected.",
        "success",
      );
      setDecision(null);
      setRemarks("");
      setReloadKey((current) => current + 1);
    } catch (actionError) {
      setError(extractErrorMessage(actionError));
    } finally {
      setSavingId("");
    }
  };

  const pageCount = Math.max(totalPages, Math.ceil(total / 20), 1);
  const filters: StatusFilter[] = [
    "PENDING",
    "APPROVED",
    "REJECTED",
    "CANCELLED",
    "ALL",
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">Team requests</p>
          <h1 className="page-title">Leave approvals</h1>
          <p className="page-subtitle">
            Review, edit, and action employee leave requests
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/admin/leave-balances"
            className="inline-flex min-h-10 items-center rounded-xl border border-primary-200 px-3 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:border-night-line dark:text-ink-soft dark:hover:bg-night-raised"
          >
            Manage annual balances
          </Link>
          <span className="flex items-center gap-2 text-sm text-primary-500 dark:text-ink-muted">
            <Clock3 className="h-4 w-4" aria-hidden="true" />{" "}
            {filter === "PENDING"
              ? `${total} awaiting review`
              : `${total} requests`}
          </span>
        </div>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <section className="surface">
        <div className="flex flex-col gap-4 border-b border-primary-100 dark:border-night-line p-4">
          <div
            className="no-scrollbar flex gap-1 overflow-x-auto"
            role="tablist"
            aria-label="Filter leave requests"
          >
            {filters.map((status) => (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={filter === status}
                onClick={() => {
                  setFilter(status);
                  setPage(1);
                }}
                className={`min-h-10 shrink-0 rounded-xl px-3 text-sm font-medium transition ${filter === status ? "bg-primary-900 dark:bg-primary-500 text-secondary-100" : "text-primary-600 dark:text-ink-muted hover:bg-primary-50 dark:hover:bg-night-raised"}`}
              >
                {status === "ALL"
                  ? "All"
                  : status.charAt(0) + status.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <label className="relative block sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-400 dark:text-ink-faint"
              aria-hidden="true"
            />
            <input
              className="field mt-0 py-2.5 pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search requests"
              aria-label="Search leave requests"
            />
          </label>
        </div>

        {isLoading ? (
          <div className="flex min-h-56 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading requests...
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Clock3
              className="mx-auto h-8 w-8 text-primary-300 dark:text-ink-faint"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-primary-900 dark:text-ink">
              {search ? "No matching requests" : "No requests in this view"}
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              {search
                ? "Try another search."
                : "Requests will appear here when employees submit them."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-primary-50 dark:bg-night-raised text-xs uppercase text-primary-500 dark:text-ink-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Employee</th>
                    <th className="px-5 py-3 font-medium">Leave type</th>
                    <th className="px-5 py-3 font-medium">Dates</th>
                    <th className="px-5 py-3 font-medium">Days</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-100 dark:divide-night-line">
                  {visibleRequests.map((request) => {
                    const employee = employees.find(
                      (item) => item._id === request.employeeId,
                    );
                    const leaveType = leaveTypes.find(
                      (item) => item._id === request.leaveTypeId,
                    );
                    return (
                      <tr key={request._id}>
                        <td className="px-5 py-4">
                          <p className="font-medium text-primary-900 dark:text-ink">
                            {employee?.name ??
                              `Employee ${request.employeeId.slice(-6)}`}
                          </p>
                          <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                            {employee?.employeeCode ?? "Employee record"}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="text-primary-800 dark:text-ink-soft">
                            {leaveType?.name ?? "Leave"}
                          </p>
                          <p className="mt-0.5 max-w-52 truncate text-xs text-primary-500 dark:text-ink-muted">
                            {request.reason || "No reason provided"}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-primary-700 dark:text-ink-soft">
                          {new Date(request.startDate).toLocaleDateString()}{" "}
                          <span className="text-primary-400 dark:text-ink-faint">
                            to
                          </span>
                          <br />
                          {new Date(request.endDate).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-4 tabular-nums text-primary-700 dark:text-ink-soft">
                          {request.totalDays ?? "—"}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[request.status]}`}
                          >
                            {request.status}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            {request.status === "PENDING" ? (
                              <>
                                <Link
                                  to={`/leave/apply/${request._id}`}
                                  title="Edit request"
                                  aria-label="Edit leave request"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-primary-600 dark:text-ink-muted hover:bg-primary-100 dark:hover:bg-night-raised"
                                >
                                  <Pencil
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </Link>
                                <button
                                  type="button"
                                  title="Approve request"
                                  aria-label="Approve leave request"
                                  onClick={() =>
                                    setDecision({ request, action: "APPROVED" })
                                  }
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  title="Reject request"
                                  aria-label="Reject leave request"
                                  onClick={() =>
                                    setDecision({ request, action: "REJECTED" })
                                  }
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            ) : (
                              <span className="px-3 py-2 text-xs text-primary-400 dark:text-ink-faint">
                                Actioned
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile: one card per request */}
            <ul className="divide-y divide-primary-100 dark:divide-night-line md:hidden">
              {visibleRequests.map((request) => {
                const employee = employees.find(
                  (item) => item._id === request.employeeId,
                );
                const leaveType = leaveTypes.find(
                  (item) => item._id === request.leaveTypeId,
                );
                return (
                  <li key={request._id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-primary-900 dark:text-ink">
                          {employee?.name ??
                            `Employee ${request.employeeId.slice(-6)}`}
                        </p>
                        <p className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                          {employee?.employeeCode ?? "Employee record"}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[request.status]}`}
                      >
                        {request.status}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                      <div className="col-span-2">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Leave type
                        </dt>
                        <dd className="mt-0.5 text-sm text-primary-800 dark:text-ink-soft">
                          {leaveType?.name ?? "Leave"}
                        </dd>
                        <dd className="mt-0.5 text-xs text-primary-500 dark:text-ink-muted">
                          {request.reason || "No reason provided"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          From
                        </dt>
                        <dd className="mt-0.5 text-sm text-primary-700 dark:text-ink-soft">
                          {new Date(request.startDate).toLocaleDateString()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          To
                        </dt>
                        <dd className="mt-0.5 text-sm text-primary-700 dark:text-ink-soft">
                          {new Date(request.endDate).toLocaleDateString()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          Days
                        </dt>
                        <dd className="mt-0.5 text-sm tabular-nums text-primary-700 dark:text-ink-soft">
                          {request.totalDays ?? "—"}
                        </dd>
                      </div>
                    </dl>
                    {request.status === "PENDING" ? (
                      <div className="flex flex-wrap gap-2">
                        <Link
                          to={`/leave/apply/${request._id}`}
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-primary-100 px-3 text-sm font-medium text-primary-700 dark:border-night-line dark:text-ink-soft active:scale-95"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision({ request, action: "APPROVED" })
                          }
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white active:scale-95"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision({ request, action: "REJECTED" })
                          }
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-rose-200 px-3 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:text-rose-300 active:scale-95"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-primary-400 dark:text-ink-faint">
                        Actioned
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <footer className="flex items-center justify-between gap-3 border-t border-primary-100 dark:border-night-line px-4 py-3 text-sm text-primary-500 dark:text-ink-muted">
          <span>
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="min-h-9 px-3 py-1.5 text-xs"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              className="min-h-9 px-3 py-1.5 text-xs"
              disabled={page >= pageCount || isLoading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </footer>
      </section>

      {decision && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setDecision(null)}
        >
          <form
            onSubmit={handleDecision}
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
            className="modal-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="review-dialog-title"
              className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
            >
              {decision.action === "APPROVED"
                ? "Approve leave request?"
                : "Reject leave request?"}
            </h2>
            <p className="mt-2 text-sm text-primary-600 dark:text-ink-muted">
              {decision.action === "APPROVED"
                ? "This will record the leave as approved and update the leave balance."
                : "This will mark the request as rejected."}
            </p>
            {decision.action === "REJECTED" && (
              <label className="mt-4 block text-sm font-medium text-primary-700 dark:text-ink-soft">
                Remarks{" "}
                <span className="font-normal text-primary-400 dark:text-ink-faint">
                  (optional)
                </span>
                <textarea
                  className="mt-1.5 block min-h-24 w-full rounded-lg border border-primary-200 dark:border-night-line px-3 py-2 text-sm dark:bg-night-raised dark:text-ink"
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                />
              </label>
            )}
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDecision(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decision.action === "REJECTED" ? "danger" : "primary"}
                isLoading={savingId === decision.request._id}
              >
                {decision.action === "APPROVED"
                  ? "Confirm approval"
                  : "Confirm rejection"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LeaveApprovals;
