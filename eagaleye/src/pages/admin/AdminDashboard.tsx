import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Clock3,
  FileText,
  Package,
  RefreshCw,
  Upload,
  Users,
} from "lucide-react";
import { api } from "../../services/api";
import { attendanceService } from "../../services/attendanceService";
import { employeeService } from "../../services/employeeService";
import { leaveService } from "../../services/leaveService";
import { extractErrorMessage } from "../../utils/errorHandler";
import { useAuth } from "../../context/AuthContext";
import { useVisibleInterval } from "../../hooks/useVisibleInterval";

interface PayrollRunSummary {
  _id: string;
  month: number;
  year: number;
  totalNet: number;
  employeeCount: number;
  status: string;
}

interface DashboardData {
  totalEmployees: number;
  pendingLeaveRequests: number;
  payrollRuns: PayrollRunSummary[];
  attendance: {
    present: number;
    late: number;
    halfDay: number;
    onLeave: number;
    absent: number;
  };
}

const formatCurrency = (amount: number) =>
  amount.toLocaleString(undefined, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });

const AdminDashboard = () => {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const attendanceRefreshInProgress = useRef(false);

  useEffect(() => {
    let isCurrent = true;

    const loadDashboard = async () => {
      try {
        const [employees, attendance, pendingLeaves, payrollResponse] =
          await Promise.all([
            employeeService.getAll(1),
            attendanceService.getSummary(),
            leaveService.getAll(1, 1, "PENDING"),
            user?.role === "admin"
              ? api.get("/api/payroll-runs", {
                  params: { page: 1, limit: 6 },
                })
              : Promise.resolve(null),
          ]);

        if (!isCurrent) return;
        const payrollRuns = Array.isArray(
          payrollResponse?.data.data.items,
        )
          ? payrollResponse.data.data.items
          : [];
        setDashboard({
          totalEmployees: employees.pagination.total,
          pendingLeaveRequests: pendingLeaves.pagination.total,
          payrollRuns,
          attendance: {
            present: Number(attendance.present ?? 0),
            late: Number(attendance.late ?? 0),
            halfDay: Number(attendance.halfDay ?? 0),
            onLeave: Number(attendance.onLeave ?? 0),
            absent: Number(attendance.absent ?? 0),
          },
        });
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    void loadDashboard();
    return () => {
      isCurrent = false;
    };
  }, [refreshKey, user?.role]);

  const refreshAttendance = useCallback(async () => {
    if (
      document.visibilityState !== "visible" ||
      attendanceRefreshInProgress.current
    ) {
      return;
    }
    attendanceRefreshInProgress.current = true;
    try {
      const attendance = await attendanceService.getSummary();
      setDashboard((current) =>
        current
          ? {
              ...current,
              attendance: {
                present: Number(attendance.present ?? 0),
                late: Number(attendance.late ?? 0),
                halfDay: Number(attendance.halfDay ?? 0),
                onLeave: Number(attendance.onLeave ?? 0),
                absent: Number(attendance.absent ?? 0),
              },
            }
          : current,
      );
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      attendanceRefreshInProgress.current = false;
    }
  }, []);

  useVisibleInterval(() => {
    void refreshAttendance();
  }, 30_000);

  const refreshDashboard = () => {
    setIsLoading(true);
    setRefreshKey((current) => current + 1);
  };

  const metrics = dashboard
    ? [
        {
          label: "Total employees",
          value: dashboard.totalEmployees,
          note: "In your workspace",
          icon: Users,
          iconStyle:
            "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
        },
        {
          label: "Present today",
          value: dashboard.attendance.present,
          note: `${dashboard.attendance.late} marked late`,
          icon: CalendarCheck,
          iconStyle:
            "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
        },
        {
          label: "On leave today",
          value: dashboard.attendance.onLeave,
          note: "Approved leave recorded",
          icon: CalendarDays,
          iconStyle:
            "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
        },
        {
          label: "Pending approvals",
          value: dashboard.pendingLeaveRequests,
          note: "Leave requests to review",
          icon: ClipboardList,
          iconStyle:
            "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
        },
      ]
    : [];

  const attendanceRows = dashboard
    ? [
        {
          label: "Present",
          value: dashboard.attendance.present,
          color: "bg-emerald-500",
        },
        {
          label: "Late",
          value: dashboard.attendance.late,
          color: "bg-amber-500",
        },
        {
          label: "Half day",
          value: dashboard.attendance.halfDay,
          color: "bg-sky-500",
        },
        {
          label: "On leave",
          value: dashboard.attendance.onLeave,
          color: "bg-rose-500",
        },
        {
          label: "Absent / unmarked",
          value: dashboard.attendance.absent,
          color: "bg-primary-400",
        },
      ]
    : [];
  const latestPayroll = dashboard?.payrollRuns[0];
  const maxPayrollNet = Math.max(
    ...(dashboard?.payrollRuns.map((run) => Number(run.totalNet) || 0) ?? []),
    0,
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">Hansaria Book · Attendance</p>
          <h1 className="page-title">Admin overview</h1>
          <p className="page-subtitle">
            {new Intl.DateTimeFormat("en-US", { dateStyle: "full" }).format(
              new Date(),
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={refreshDashboard}
          disabled={isLoading}
          aria-label="Refresh dashboard"
          title="Refresh dashboard"
          className="inline-flex h-11 w-11 items-center justify-center self-start rounded-xl border border-primary-200 dark:border-night-line bg-white dark:bg-night-panel text-primary-700 dark:text-ink-soft transition hover:border-secondary-400 hover:bg-secondary-50 dark:hover:bg-night-raised disabled:cursor-wait disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </header>

      {error && (
        <div
          className="alert-error flex flex-wrap items-center justify-between gap-3"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            className="font-semibold underline underline-offset-2"
            onClick={refreshDashboard}
          >
            Try again
          </button>
        </div>
      )}

      {!dashboard && isLoading && (
        <div
          className="surface px-5 py-12 text-center text-sm text-primary-500 dark:text-ink-muted"
          role="status"
        >
          <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary-100 dark:border-night-line border-t-primary-600 dark:border-t-primary-400 align-middle" />
          <span className="ml-3 align-middle">Loading dashboard data...</span>
        </div>
      )}

      {dashboard && (
        <>
          <section
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
            aria-label="Workforce summary"
          >
            {metrics.map(({ label, value, note, icon: Icon, iconStyle }) => (
              <article
                key={label}
                className="surface p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-soft dark:hover:shadow-none"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-500 dark:text-ink-muted">
                      {label}
                    </p>
                    <p className="mt-3 font-heading text-4xl font-semibold tabular-nums text-primary-950 dark:text-ink">
                      {value.toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ring-1 ring-inset ring-primary-950/[0.05] dark:ring-white/5 ${iconStyle}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-xs text-primary-500 dark:text-ink-muted">
                  {note}
                </p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
            <article className="surface p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4 border-b border-primary-100 dark:border-night-line pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Today&apos;s attendance
                  </h2>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    Status across your employee roster
                  </p>
                </div>
                <Clock3
                  className="mt-1 h-5 w-5 text-primary-400 dark:text-ink-faint"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-5 space-y-4">
                {attendanceRows.map((row) => {
                  const percentage = dashboard.totalEmployees
                    ? Math.min(
                        (row.value / dashboard.totalEmployees) * 100,
                        100,
                      )
                    : 0;

                  return (
                    <div key={row.label}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="text-primary-600 dark:text-ink-muted">
                          {row.label}
                        </span>
                        <span className="font-medium tabular-nums text-primary-900 dark:text-ink">
                          {row.value}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-primary-100 dark:bg-night-raised">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            <article className="surface p-5 sm:p-6">
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Quick access
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Go to a common admin task
              </p>
              <nav
                className="mt-4 grid grid-cols-4 gap-2 sm:block sm:divide-y sm:divide-primary-100 sm:dark:divide-night-line"
                aria-label="Admin sections"
              >
                {[
                  {
                    label: "Manage employees",
                    to: "/admin/employees",
                    icon: Users,
                  },
                  { label: "Manage assets", to: "/assets", icon: Package },
                  {
                    label: "Review attendance",
                    to: "/admin/attendance",
                    icon: CalendarCheck,
                  },
                  {
                    label: "Approve leave",
                    to: "/admin/leave-approvals",
                    icon: ClipboardList,
                  },
                  {
                    label: "Assign leave balances",
                    to: "/admin/leave-balances",
                    icon: CalendarDays,
                  },
                  {
                    label: "Customise payslip",
                    to: "/admin/payslip",
                    icon: FileText,
                  },
                  ...(user?.role === "admin"
                    ? [
                        {
                          label: "Upload payroll register",
                          to: "/admin/payroll",
                          icon: Upload,
                        },
                      ]
                    : []),
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    title={item.label}
                    className="group flex min-h-12 items-center justify-between gap-3 py-3 text-sm font-medium text-primary-700 transition hover:text-secondary-700 dark:text-ink-soft dark:hover:text-secondary-300 max-sm:flex-col max-sm:justify-center max-sm:gap-2 max-sm:rounded-2xl max-sm:border max-sm:border-primary-100 max-sm:bg-white/80 max-sm:p-2 max-sm:shadow-soft dark:max-sm:border-night-line dark:max-sm:bg-night-panel"
                  >
                    <span className="hidden h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-white to-secondary-100 text-primary-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_10px_-5px_rgba(15,23,42,0.35)] dark:from-night-panel dark:to-night-raised dark:text-secondary-200 max-sm:flex">
                      <item.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="max-sm:sr-only">{item.label}</span>
                    <ArrowRight
                      className="h-4 w-4 text-primary-400 dark:text-ink-faint max-sm:hidden"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </nav>
            </article>
          </section>

          <section className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(240px,1fr)]">
            <article className="surface p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-primary-100 dark:border-night-line pb-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Payroll overview
                  </h2>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    Net payroll across the latest runs
                  </p>
                </div>
                {latestPayroll && (
                  <div className="text-right">
                    <p className="text-xs text-primary-500 dark:text-ink-muted">
                      Latest ·{" "}
                      {new Intl.DateTimeFormat("en", {
                        month: "short",
                        year: "numeric",
                      }).format(
                        new Date(
                          latestPayroll.year,
                          latestPayroll.month - 1,
                          1,
                        ),
                      )}
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-primary-900 dark:text-ink">
                      {formatCurrency(Number(latestPayroll.totalNet) || 0)}
                    </p>
                  </div>
                )}
              </div>
              {dashboard.payrollRuns.length ? (
                <div
                  className="mt-5 flex h-44 items-end gap-3 border-b border-primary-100 dark:border-night-line px-1"
                  aria-label="Recent payroll totals"
                >
                  {dashboard.payrollRuns
                    .slice()
                    .reverse()
                    .map((run) => {
                      const amount = Number(run.totalNet) || 0;
                      const height = maxPayrollNet
                        ? Math.max((amount / maxPayrollNet) * 100, 4)
                        : 4;
                      const month = new Intl.DateTimeFormat("en", {
                        month: "short",
                      }).format(new Date(run.year, run.month - 1, 1));
                      return (
                        <div
                          key={run._id}
                          className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                          title={`${month} ${run.year}: ${formatCurrency(amount)} · ${run.status}`}
                        >
                          <span className="hidden max-w-full truncate text-[10px] tabular-nums text-primary-500 dark:text-ink-muted sm:block">
                            {formatCurrency(amount)}
                          </span>
                          <div
                            className="w-full max-w-12 rounded-t bg-gradient-to-t from-secondary-600 to-secondary-400 transition-all"
                            style={{ height: `${height}%` }}
                          />
                          <span className="pb-2 text-xs text-primary-500 dark:text-ink-muted">
                            {month}
                          </span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-primary-800 dark:text-ink-soft">
                    {user?.role === "hr"
                      ? "Payroll totals are limited to administrators"
                      : "No payroll runs yet"}
                  </p>
                  <p className="mt-1 text-xs text-primary-500 dark:text-ink-muted">
                    {user?.role === "hr"
                      ? "Assigned employee payslips remain available to HR."
                      : "Payroll totals will appear after the first run."}
                  </p>
                </div>
              )}
            </article>

            <article className="surface p-5 sm:p-6">
              <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                Latest payroll run
              </h2>
              {latestPayroll ? (
                <>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    {new Intl.DateTimeFormat("en", {
                      month: "long",
                      year: "numeric",
                    }).format(
                      new Date(latestPayroll.year, latestPayroll.month - 1, 1),
                    )}
                  </p>
                  <dl className="mt-5 space-y-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-primary-500 dark:text-ink-muted">
                        Employees
                      </dt>
                      <dd className="font-medium tabular-nums text-primary-900 dark:text-ink">
                        {latestPayroll.employeeCount}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-primary-500 dark:text-ink-muted">
                        Status
                      </dt>
                      <dd className="font-medium text-primary-900 dark:text-ink">
                        {latestPayroll.status}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3 border-t border-primary-100 dark:border-night-line pt-3">
                      <dt className="font-medium text-primary-700 dark:text-ink-soft">
                        Net payroll
                      </dt>
                      <dd className="font-semibold tabular-nums text-primary-900 dark:text-ink">
                        {formatCurrency(Number(latestPayroll.totalNet) || 0)}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="mt-2 text-sm text-primary-500 dark:text-ink-muted">
                  {user?.role === "hr"
                    ? "Payroll run details are available to company administrators."
                    : "No payroll totals are available yet."}
                </p>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  );
};

export default AdminDashboard;
