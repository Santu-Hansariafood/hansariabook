import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Download, FileText, Sparkles, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Spinner from "../../components/ui/Spinner";
import PayslipDocument, {
  formatPayslipPeriod,
} from "../../components/payslip/PayslipDocument";
import { useAuth } from "../../context/AuthContext";
import { payslipService } from "../../services/payslipService";
import {
  defaultPayslipTemplate,
  payslipTemplateService,
} from "../../services/payslipTemplateService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Payslip, PayslipTemplate } from "../../types";

const formatAmount = (amount: number) =>
  amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const PayslipView = () => {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [selectedPayslip, setSelectedPayslip] = useState<Payslip | null>(null);
  const [template, setTemplate] = useState<PayslipTemplate>(
    defaultPayslipTemplate,
  );
  const [page, setPage] = useState(1);
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void payslipTemplateService
      .get()
      .then(setTemplate)
      .catch(() => setTemplate(defaultPayslipTemplate));
  }, []);

  useEffect(() => {
    if (!selectedPayslip) return;
    document.body.classList.add("payslip-printing");
    return () => document.body.classList.remove("payslip-printing");
  }, [selectedPayslip]);

  useEffect(() => {
    let isCurrent = true;
    const loadPayslips = async () => {
      if (user?.role === "employee" && !user.employeeId) {
        setPayslips([]);
        setTotal(0);
        setTotalPages(0);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      try {
        const result = await payslipService.getAll(
          page,
          20,
          month ? Number(month) : undefined,
          year ? Number(year) : undefined,
        );
        if (!isCurrent) return;
        setPayslips(result.items);
        setTotal(result.pagination.total);
        setTotalPages(result.pagination.totalPages);
        setError("");
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadPayslips();
    return () => {
      isCurrent = false;
    };
  }, [month, page, user?.employeeId, user?.role, year]);

  const openPayslip = async (payslip: Payslip) => {
    setIsDetailLoading(true);
    setError("");
    try {
      setSelectedPayslip(await payslipService.getById(payslip._id));
    } catch (detailError) {
      setError(extractErrorMessage(detailError));
    } finally {
      setIsDetailLoading(false);
    }
  };

  const downloadPdf = async (id: string) => {
    setIsDownloading(true);
    setError("");
    try {
      await payslipService.downloadPdf(id);
    } catch (downloadError) {
      setError(extractErrorMessage(downloadError));
    } finally {
      setIsDownloading(false);
    }
  };

  const pageCount = Math.max(totalPages, 1);
  const employeeName = (payslip: Payslip) =>
    typeof payslip.employeeId === "string"
      ? (user?.name ?? `Employee ${payslip.employeeId.slice(-6)}`)
      : payslip.employeeId.name;

  return (
    <div className="space-y-6">
      <header>
        <p className="page-kicker">Compensation</p>
        <h1 className="page-title">Payslips</h1>
        <p className="page-subtitle">
          Filter by month and year. Downloaded PDFs are password-protected with
          your date of birth in DDMMYYYY format.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <section
        className="surface grid gap-4 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        aria-label="Filter payslips by period"
      >
        <label className="space-y-1.5 text-sm font-medium text-primary-800 dark:text-ink-soft">
          Month
          <select
            className="min-h-11 w-full rounded-xl border border-primary-200 bg-white px-3 text-sm text-primary-900 dark:border-night-line dark:bg-night-panel dark:text-ink"
            value={month}
            onChange={(event) => {
              setMonth(event.target.value);
              setPage(1);
              setSelectedPayslip(null);
            }}
          >
            <option value="">All months</option>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index + 1} value={index + 1}>
                {new Intl.DateTimeFormat("en", { month: "long" }).format(
                  new Date(2020, index, 1),
                )}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium text-primary-800 dark:text-ink-soft">
          Year
          <input
            className="min-h-11 w-full rounded-xl border border-primary-200 bg-white px-3 text-sm text-primary-900 dark:border-night-line dark:bg-night-panel dark:text-ink"
            type="number"
            min="2000"
            max={new Date().getFullYear() + 1}
            step="1"
            value={year}
            onChange={(event) => {
              setYear(event.target.value);
              setPage(1);
              setSelectedPayslip(null);
            }}
            placeholder="All years"
          />
        </label>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setMonth("");
            setYear("");
            setPage(1);
            setSelectedPayslip(null);
          }}
          disabled={!month && !year}
        >
          Clear filters
        </Button>
      </section>

      <section className="surface overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-primary-100/80 px-5 py-4 dark:border-night-line">
          <div>
            <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
              Salary statements
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              {total.toLocaleString()} payslips available
            </p>
          </div>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary-100 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
        {isLoading ? (
          <div className="flex min-h-52 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading payslips...
          </div>
        ) : payslips.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Sparkles
              className="mx-auto h-9 w-9 text-secondary-400 dark:text-secondary-300"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-sm font-semibold text-primary-900 dark:text-ink">
              No payslips available
            </h2>
            <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
              {user?.role === "employee" && !user.employeeId
                ? "Ask an administrator to link your account to an employee profile."
                : "Your payslips will appear here after payroll has been processed."}
            </p>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {payslips.map((payslip, index) => (
              <motion.button
                key={payslip._id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04, duration: 0.35 }}
                onClick={() => void openPayslip(payslip)}
                className="input-card group text-left"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-secondary-700 dark:text-secondary-300">
                  {formatPayslipPeriod(payslip)}
                </p>
                <p className="mt-2 font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                  {employeeName(payslip)}
                </p>
                <p className="mt-1 text-xs text-primary-400 dark:text-ink-faint">
                  Issued {new Date(payslip.createdAt).toLocaleDateString()}
                </p>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-primary-400 dark:text-ink-faint">
                      In-hand salary
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-primary-950 dark:text-ink">
                      {formatAmount(payslip.netSalary)}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-secondary-700 opacity-0 transition group-hover:opacity-100 dark:text-secondary-300">
                    Open
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        )}
        <footer className="flex items-center justify-between gap-3 border-t border-primary-100/80 px-4 py-3 text-sm text-primary-500 dark:border-night-line dark:text-ink-muted">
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

      {selectedPayslip && (
        <div className="space-y-4">
          <div className="payslip-print-hidden flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-primary-500 dark:text-ink-muted">
              Preview uses the company template set by administration.
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                isLoading={isDownloading}
                onClick={() => void downloadPdf(selectedPayslip._id)}
              >
                <Download className="h-4 w-4" aria-hidden="true" /> Download PDF
              </Button>
              <button
                type="button"
                aria-label="Close payslip details"
                onClick={() => setSelectedPayslip(null)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-primary-500 hover:bg-white dark:text-ink-muted dark:hover:bg-night-raised"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {isDetailLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : (
            <PayslipDocument
              payslip={selectedPayslip}
              template={template}
              employeeFallback={employeeName(selectedPayslip)}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default PayslipView;
