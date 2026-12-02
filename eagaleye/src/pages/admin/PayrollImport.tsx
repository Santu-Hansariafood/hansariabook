import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Navigate } from "react-router-dom";
import {
  Check,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import {
  payrollImportService,
  type PayrollImportBatch,
  type PayrollImportInputRow,
  type PayrollImportSummary,
} from "../../services/payrollImportService";
import { extractErrorMessage } from "../../utils/errorHandler";
import {
  downloadPayrollTemplate,
  parsePayrollWorkbook,
} from "../../utils/payrollSpreadsheet";

const currentDate = new Date();
const formatCurrency = (amount: number) =>
  amount.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });

const statusClass: Record<PayrollImportBatch["status"], string> = {
  PENDING_APPROVAL:
    "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200",
  APPROVING: "bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200",
  APPROVED:
    "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200",
  REJECTED: "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200",
};

const PayrollImport = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [month, setMonth] = useState(String(currentDate.getMonth() + 1));
  const [year, setYear] = useState(String(currentDate.getFullYear()));
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<PayrollImportInputRow[]>([]);
  const [batches, setBatches] = useState<PayrollImportSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [batchDetails, setBatchDetails] = useState<PayrollImportBatch | null>(
    null,
  );
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isActing, setIsActing] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    "approve" | "reject" | "retry" | null
  >(null);
  const [error, setError] = useState("");
  const selectedSummary = useMemo(
    () => batches.find((batch) => batch._id === selectedId) ?? batches[0],
    [batches, selectedId],
  );
  const selectedBatch = batchDetails?._id === selectedId ? batchDetails : null;

  const loadBatches = useCallback(async () => {
    setError("");
    try {
      const items = await payrollImportService.list();
      setBatches(items);
      setSelectedId((current) =>
        items.some((batch) => batch._id === current)
          ? current
          : (items[0]?._id ?? ""),
      );
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin") void loadBatches();
  }, [loadBatches, user?.role]);

  useEffect(() => {
    if (!selectedId) {
      setBatchDetails(null);
      return;
    }
    let isCurrent = true;
    setIsDetailLoading(true);
    payrollImportService
      .get(selectedId)
      .then((batch) => {
        if (isCurrent) setBatchDetails(batch);
      })
      .catch((detailError) => {
        if (isCurrent) setError(extractErrorMessage(detailError));
      })
      .finally(() => {
        if (isCurrent) setIsDetailLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [selectedId, detailRefreshKey]);

  if (user?.role !== "admin") return <Navigate to="/dashboard" replace />;

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    setError("");
    try {
      const parsed = await parsePayrollWorkbook(file);
      setRows(parsed);
      setFileName(file.name);
      showToast(`${parsed.length} payroll row(s) ready for review.`, "success");
    } catch (parseError) {
      setRows([]);
      setFileName("");
      setError(extractErrorMessage(parseError));
    } finally {
      setIsParsing(false);
      event.target.value = "";
    }
  };

  const handleStageImport = async () => {
    setIsSubmitting(true);
    setError("");
    try {
      const batch = await payrollImportService.create({
        month: Number(month),
        year: Number(year),
        fileName,
        rows,
      });
      setRows([]);
      setFileName("");
      showToast(
        "Payroll register uploaded and staged for admin approval.",
        "success",
      );
      await loadBatches();
      setSelectedId(batch._id);
      setDetailRefreshKey((current) => current + 1);
    } catch (submitError) {
      setError(extractErrorMessage(submitError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBatchAction = async () => {
    if (!selectedBatch || !confirmAction) return;
    setIsActing(true);
    setError("");
    try {
      if (confirmAction === "approve" || confirmAction === "retry") {
        const result = await payrollImportService.approve(selectedBatch._id);
        const { sent, failed, heldForDateOfBirth } = result.delivery;
        showToast(
          `Payroll approved. ${sent} email(s) sent, ${failed} delivery issue(s), ${heldForDateOfBirth} payslip(s) held for missing date of birth.`,
          failed || heldForDateOfBirth ? "info" : "success",
        );
      } else {
        await payrollImportService.reject(selectedBatch._id);
        showToast("Payroll import rejected.", "success");
      }
      setConfirmAction(null);
      await loadBatches();
      setDetailRefreshKey((current) => current + 1);
    } catch (actionError) {
      setError(extractErrorMessage(actionError));
    } finally {
      setIsActing(false);
    }
  };

  const canResumeApproval =
    selectedBatch?.status === "APPROVING" &&
    Date.now() - new Date(selectedBatch.updatedAt).getTime() >= 5 * 60 * 1000;
  const canApprove =
    selectedBatch?.status === "PENDING_APPROVAL" || canResumeApproval;
  const totalPreviewRows = rows.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">Administration · Payroll</p>
          <h1 className="page-title">Payroll register</h1>
          <p className="page-subtitle">
            Upload the monthly Excel register, review its stored rows, and
            approve before payslips are released.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void loadBatches();
            setDetailRefreshKey((current) => current + 1);
          }}
          isLoading={isLoading}
          className="self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <Card variant="input" as="section" className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary-100 dark:bg-night-raised text-secondary-800 dark:text-secondary-200">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
              Upload payroll Excel
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              The server validates employee codes and calculates gross,
              deductions, and net pay. Uploading does not create active
              payslips.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-primary-800 dark:text-ink-soft">
            Payroll month
            <select
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="mt-2 min-h-11 w-full rounded-xl border border-primary-200 dark:border-night-line bg-white dark:bg-night-panel px-3 text-sm text-primary-900 dark:text-ink"
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map(
                (value) => (
                  <option key={value} value={value}>
                    {new Intl.DateTimeFormat("en", { month: "long" }).format(
                      new Date(2020, value - 1, 1),
                    )}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="block text-sm font-medium text-primary-800 dark:text-ink-soft">
            Payroll year
            <input
              type="number"
              min="2000"
              max={currentDate.getFullYear() + 1}
              value={year}
              onChange={(event) => setYear(event.target.value)}
              className="mt-2 min-h-11 w-full rounded-xl border border-primary-200 dark:border-night-line bg-white dark:bg-night-panel px-3 text-sm text-primary-900 dark:text-ink"
            />
          </label>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx"
            onChange={handleFile}
            className="sr-only"
            aria-label="Select payroll workbook"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            isLoading={isParsing}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Choose Excel file
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => void downloadPayrollTemplate()}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download template
          </Button>
          {fileName && (
            <span className="min-w-0 truncate text-sm text-primary-600 dark:text-ink-muted">
              {fileName} · {totalPreviewRows} rows
            </span>
          )}
        </div>

        {rows.length > 0 && (
          <>
            <div className="hidden overflow-x-auto rounded-xl border border-primary-100 dark:border-night-line md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-primary-50 dark:bg-night-panel text-xs uppercase tracking-wide text-primary-600 dark:text-ink-muted">
                  <tr>
                    {[
                      "Row",
                      "Employee code",
                      "Basic",
                      "HRA",
                      "Conveyance",
                      "Special allowance",
                      "Employee PF",
                      "Employer PF",
                      "ESI",
                      "Professional tax",
                    ].map((label) => (
                      <th key={label} className="whitespace-nowrap px-3 py-3">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-100 dark:divide-night-line bg-white dark:bg-night-panel">
                  {rows.slice(0, 10).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-3 py-3 tabular-nums">
                        {row.rowNumber}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium">
                        {row.employeeCode || "—"}
                      </td>
                      {[
                        row.basicSalary,
                        row.hra,
                        row.conveyance,
                        row.specialAllowance,
                        row.pfDeduction,
                        row.employerPfContribution ?? 0,
                        row.esiDeduction,
                        row.ptDeduction,
                      ].map((amount, index) => (
                        <td
                          key={`${row.rowNumber}-${index}`}
                          className="whitespace-nowrap px-3 py-3 tabular-nums"
                        >
                          {String(amount)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-primary-100 dark:divide-night-line md:hidden">
              {rows.slice(0, 10).map((row) => (
                <li key={row.rowNumber} className="px-4 py-4">
                  <p className="font-medium text-primary-900 dark:text-ink">
                    {row.employeeCode || "—"}
                  </p>
                  <dl className="mt-2 grid gap-2.5">
                    <div className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                        Row
                      </dt>
                      <dd className="min-w-0 tabular-nums text-primary-900 dark:text-ink">
                        {row.rowNumber}
                      </dd>
                    </div>
                    {(
                      [
                        ["Basic", row.basicSalary],
                        ["HRA", row.hra],
                        ["Conveyance", row.conveyance],
                        ["Special allowance", row.specialAllowance],
                        ["Employee PF", row.pfDeduction],
                        ["Employer PF", row.employerPfContribution ?? 0],
                        ["ESI", row.esiDeduction],
                        ["Professional tax", row.ptDeduction],
                      ] as [string, number | string][]
                    ).map(([label, amount]) => (
                      <div
                        key={label}
                        className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1"
                      >
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                          {label}
                        </dt>
                        <dd className="min-w-0 tabular-nums text-primary-900 dark:text-ink">
                          {String(amount)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            {rows.length > 10 && (
              <p className="text-xs text-primary-500 dark:text-ink-muted">
                Showing the first 10 of {rows.length} rows. All rows will be
                included in the staged register.
              </p>
            )}
            <Button
              type="button"
              onClick={() => void handleStageImport()}
              isLoading={isSubmitting}
              disabled={!fileName || !month || !year}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Upload for approval
            </Button>
          </>
        )}
      </Card>

      <section className="grid gap-6 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
        <Card as="section" className="space-y-4">
          <div>
            <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
              Import history
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              Pending registers must be approved before generating employee
              payslips.
            </p>
          </div>
          {isLoading ? (
            <div className="flex items-center gap-3 py-8 text-sm text-primary-500 dark:text-ink-muted">
              <Spinner /> Loading payroll batches...
            </div>
          ) : batches.length ? (
            <ul className="space-y-2">
              {batches.map((batch) => (
                <li key={batch._id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(batch._id);
                      setConfirmAction(null);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${selectedId === batch._id ? "border-secondary-400 bg-secondary-50 dark:bg-night-raised" : "border-primary-100 dark:border-night-line hover:border-primary-300 dark:hover:border-night-line"}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-primary-900 dark:text-ink">
                        {new Intl.DateTimeFormat("en", {
                          month: "short",
                          year: "numeric",
                        }).format(new Date(batch.year, batch.month - 1, 1))}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass[batch.status]}`}
                      >
                        {batch.status.replace("_", " ")}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-primary-500 dark:text-ink-muted">
                      {batch.sourceFileName} · {batch.employeeCount} employees
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-5 text-sm text-primary-500 dark:text-ink-muted">
              No payroll imports yet.
            </p>
          )}
        </Card>

        <Card as="section" className="space-y-4">
          {selectedSummary ? (
            selectedBatch ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                      Batch review
                    </h2>
                    <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                      {selectedBatch.sourceFileName} ·{" "}
                      {new Intl.DateTimeFormat("en", {
                        month: "long",
                        year: "numeric",
                      }).format(
                        new Date(
                          selectedBatch.year,
                          selectedBatch.month - 1,
                          1,
                        ),
                      )}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusClass[selectedBatch.status]}`}
                  >
                    {selectedBatch.status.replace("_", " ")}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-3 rounded-xl bg-primary-50 dark:bg-night-panel p-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-primary-500 dark:text-ink-muted">
                      Employees
                    </dt>
                    <dd className="mt-1 font-semibold tabular-nums">
                      {selectedBatch.employeeCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-primary-500 dark:text-ink-muted">
                      Gross
                    </dt>
                    <dd className="mt-1 font-semibold tabular-nums">
                      {formatCurrency(selectedBatch.totalGross)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-primary-500 dark:text-ink-muted">
                      Deductions
                    </dt>
                    <dd className="mt-1 font-semibold tabular-nums">
                      {formatCurrency(selectedBatch.totalDeductions)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-primary-500 dark:text-ink-muted">
                      In-hand salary
                    </dt>
                    <dd className="mt-1 font-semibold tabular-nums">
                      {formatCurrency(selectedBatch.totalNet)}
                    </dd>
                  </div>
                </dl>
                <div className="hidden max-h-[28rem] overflow-auto rounded-xl border border-primary-100 dark:border-night-line md:block">
                  <table className="min-w-full text-left text-sm">
                    <thead className="sticky top-0 bg-primary-50 dark:bg-night-panel text-xs uppercase tracking-wide text-primary-600 dark:text-ink-muted">
                      <tr>
                        {[
                          "Code",
                          "Employee",
                          "Present",
                          "Absent",
                          "Leave",
                          "LOP",
                          "Gross",
                          "Deductions",
                          "Employer PF",
                          "In-hand",
                        ].map((label) => (
                          <th
                            key={label}
                            className="whitespace-nowrap px-3 py-3"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-primary-100 dark:divide-night-line bg-white dark:bg-night-panel">
                      {selectedBatch.rows.map((row) => {
                        const employee =
                          typeof row.employeeId === "string"
                            ? undefined
                            : row.employeeId;
                        return (
                          <tr
                            key={`${row.rowNumber}-${employee?._id ?? row.employeeCode}`}
                          >
                            <td className="whitespace-nowrap px-3 py-3 font-medium">
                              {row.employeeCode}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3">
                              {employee?.name ?? "Employee"}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {row.presentDays}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {row.absentDays}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {row.leaveDays}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {row.lopDays}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                              {formatCurrency(row.grossSalary)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                              {formatCurrency(row.totalDeductions)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                              {formatCurrency(
                                row.employerContributions?.pf ?? 0,
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                              {formatCurrency(row.netSalary)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-primary-100 dark:divide-night-line md:hidden">
                  {selectedBatch.rows.map((row) => {
                    const employee =
                      typeof row.employeeId === "string"
                        ? undefined
                        : row.employeeId;
                    return (
                      <li
                        key={`${row.rowNumber}-${employee?._id ?? row.employeeCode}`}
                        className="px-4 py-4"
                      >
                        <p className="font-medium text-primary-900 dark:text-ink">
                          {row.employeeCode}
                        </p>
                        <dl className="mt-2 grid gap-2.5">
                          {(
                            [
                              ["Employee", employee?.name ?? "Employee"],
                              ["Present", row.presentDays],
                              ["Absent", row.absentDays],
                              ["Leave", row.leaveDays],
                              ["LOP", row.lopDays],
                              ["Gross", formatCurrency(row.grossSalary)],
                              ["Deductions", formatCurrency(row.totalDeductions)],
                              [
                                "Employer PF",
                                formatCurrency(
                                  row.employerContributions?.pf ?? 0,
                                ),
                              ],
                              ["In-hand", formatCurrency(row.netSalary)],
                            ] as [string, number | string][]
                          ).map(([label, value]) => (
                            <div
                              key={label}
                              className="grid grid-cols-[minmax(4.75rem,auto)_1fr] items-baseline gap-x-3 gap-y-1"
                            >
                              <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                                {label}
                              </dt>
                              <dd className="min-w-0 tabular-nums text-primary-900 dark:text-ink">
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    );
                  })}
                </ul>
                {(canApprove || selectedBatch.status === "APPROVED") && (
                  <div className="space-y-3 border-t border-primary-100 dark:border-night-line pt-4">
                    {confirmAction ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="mr-auto text-sm text-primary-700 dark:text-ink-soft">
                          {confirmAction === "reject"
                            ? "Reject this payroll register?"
                            : confirmAction === "retry"
                              ? "Retry delivery for eligible payslips that have not been emailed?"
                              : "Approve this register and issue eligible payslips?"}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setConfirmAction(null)}
                          disabled={isActing}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant={
                            confirmAction === "reject" ? "danger" : "primary"
                          }
                          onClick={() => void handleBatchAction()}
                          isLoading={isActing}
                        >
                          {confirmAction === "reject" ? (
                            <X className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                          Confirm {confirmAction}
                        </Button>
                      </div>
                    ) : selectedBatch.status === "APPROVED" ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setConfirmAction("retry")}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Retry pending email delivery
                      </Button>
                    ) : (
                      <div className="flex flex-wrap gap-3">
                        <Button
                          type="button"
                          onClick={() => setConfirmAction("approve")}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          {canResumeApproval
                            ? "Resume approval"
                            : "Approve & issue payslips"}
                        </Button>
                        {selectedBatch.status === "PENDING_APPROVAL" && (
                          <Button
                            type="button"
                            variant="danger"
                            onClick={() => setConfirmAction("reject")}
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                            Reject import
                          </Button>
                        )}
                      </div>
                    )}
                    {selectedBatch.status === "APPROVING" &&
                      !canResumeApproval && (
                        <p
                          className="border-t border-primary-100 dark:border-night-line pt-4 text-sm text-sky-800 dark:text-sky-200"
                          role="status"
                        >
                          Approval is processing. If it does not finish, refresh
                          this page and resume after a few minutes.
                        </p>
                      )}
                  </div>
                )}
                {selectedBatch.status === "APPROVED" && (
                  <>
                    <p className="text-sm text-emerald-800 dark:text-emerald-200">
                      Approved payroll is available to employees. Payslips
                      without a date of birth remain held until the employee
                      record is updated.
                    </p>
                  </>
                )}
              </>
            ) : isDetailLoading ? (
              <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
                <Spinner /> Loading payroll batch...
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-primary-500 dark:text-ink-muted">
                Unable to load this payroll batch. Refresh to try again.
              </div>
            )
          ) : (
            <div className="py-12 text-center text-sm text-primary-500 dark:text-ink-muted">
              Select an import to review its employee rows and totals.
            </div>
          )}
        </Card>
      </section>
    </div>
  );
};

export default PayrollImport;
