import { motion } from "framer-motion";
import { Building2, CalendarDays, FileText, Wallet } from "lucide-react";
import LazyImage from "../ui/LazyImage";
import type { Payslip, PayslipTemplate } from "../../types";

interface PayslipDocumentProps {
  payslip: Payslip;
  template: PayslipTemplate;
  employeeFallback?: string;
}

const numberToIndianWords = (value: number): string => {
  const smallNumbers = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
  ];
  const tens = [
    "",
    "",
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
  ];
  const scales: Array<[number, string]> = [
    [10000000, "crore"],
    [100000, "lakh"],
    [1000, "thousand"],
  ];
  if (value < 20) return smallNumbers[value];
  if (value < 100)
    return `${tens[Math.floor(value / 10)]}${value % 10 ? `-${smallNumbers[value % 10]}` : ""}`;
  if (value < 1000)
    return `${smallNumbers[Math.floor(value / 100)]} hundred${value % 100 ? ` ${numberToIndianWords(value % 100)}` : ""}`;
  const scale = scales.find(([amount]) => value >= amount);
  if (!scale) return "";
  const [amount, name] = scale;
  const remainder = value % amount;
  return `${numberToIndianWords(Math.floor(value / amount))} ${name}${remainder ? ` ${numberToIndianWords(remainder)}` : ""}`;
};

const amountInWords = (amount: number, currency: string) => {
  const totalPaise = Math.round(Number(amount || 0) * 100);
  const whole = Math.floor(Math.abs(totalPaise) / 100);
  const paise = Math.abs(totalPaise) % 100;
  const unit = currency === "INR" ? "Rupees" : currency;
  const subunit = currency === "INR" ? "Paise" : "Minor units";
  const paiseText = paise
    ? ` and ${numberToIndianWords(paise)} ${subunit}`
    : "";
  return `${totalPaise < 0 ? "Minus " : ""}${unit} ${numberToIndianWords(whole)}${paiseText} only`;
};

const formatAmount = (amount: number, currency: string) =>
  `${currency} ${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const formatPayslipPeriod = (payslip: Payslip) => {
  if (typeof payslip.payrollRunId === "string") return "Payroll period";
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(
    new Date(payslip.payrollRunId.year, payslip.payrollRunId.month - 1, 1),
  );
};

const lookupName = (value: unknown, key: "name" | "title") => {
  if (!value || typeof value === "string") return "";
  const record = value as Record<string, string>;
  return record[key] || "";
};

const PayslipDocument = ({
  payslip,
  template,
  employeeFallback = "Employee",
}: PayslipDocumentProps) => {
  const employee =
    typeof payslip.employeeId === "string" ? null : payslip.employeeId;
  const employeeName = employee?.name ?? employeeFallback;
  const department = lookupName(employee?.departmentId, "name");
  const designation = lookupName(employee?.designationId, "title");
  const leaveBalances = payslip.leaveBalances ?? [];
  const leaveTotals = leaveBalances.reduce(
    (totals, balance) => ({
      allotted: totals.allotted + balance.allotted,
      carryForwarded: totals.carryForwarded + (balance.carryForwarded ?? 0),
      used: totals.used + balance.used,
      remaining: totals.remaining + balance.remaining,
    }),
    { allotted: 0, carryForwarded: 0, used: 0, remaining: 0 },
  );
  const earnings = [
    ["Basic salary", payslip.earnings?.basic ?? 0],
    ["House rent allowance", payslip.earnings?.hra ?? 0],
    ["Conveyance allowance", payslip.earnings?.conveyance ?? 0],
    ["Special allowance", payslip.earnings?.specialAllowance ?? 0],
  ] as const;
  const deductions = [
    ["Employee PF", payslip.deductions?.pf ?? 0],
    ["ESI", payslip.deductions?.esi ?? 0],
    ["Professional tax", payslip.deductions?.pt ?? 0],
  ] as const;
  const attendanceItems = [
    ["Present", payslip.presentDays],
    ["Absent", payslip.absentDays],
    ["Leave taken", payslip.leaveDays],
    ["Loss of pay", payslip.lopDays],
    ["Overtime hours", payslip.overtimeHours],
  ] as const;

  return (
    <motion.article
      id="payslip-print-area"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="payslip-document mx-auto w-full max-w-[210mm] overflow-hidden rounded-2xl border border-neutral-300 bg-white text-neutral-900 shadow-lift"
    >
      <header className="flex items-center justify-between gap-4 bg-neutral-900 px-5 py-4 text-white sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
            {template.logoUrl ? (
              <LazyImage
                src={template.logoUrl}
                alt={`${template.companyName} logo`}
                className="h-full w-full object-contain"
              />
            ) : (
              <Building2
                className="h-7 w-7 text-neutral-500"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-xl font-semibold text-white sm:text-2xl">
              {template.companyName}
            </h1>
            {template.companyTagline && (
              <p className="mt-0.5 truncate text-xs text-white/75">
                {template.companyTagline}
              </p>
            )}
            {template.companyAddress && (
              <p className="mt-1 truncate text-xs text-white/65">
                {template.companyAddress}
              </p>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/70">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />{" "}
            {template.documentTitle}
          </p>
          <p className="mt-1 font-heading text-lg font-semibold sm:text-xl">
            {formatPayslipPeriod(payslip)}
          </p>
          <p className="mt-0.5 text-[11px] text-white/70">
            Issued {new Date(payslip.createdAt).toLocaleDateString("en-IN")}
          </p>
        </div>
      </header>
      <div className="h-1 bg-neutral-900" />

      <main className="space-y-3.5 p-4 sm:p-5">
        <section className="grid gap-3 rounded-xl border border-neutral-200 p-4 sm:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
              Employee
            </p>
            <h2 className="mt-1 truncate font-heading text-xl font-semibold text-neutral-900">
              {employeeName}
            </h2>
            <p className="mt-1 truncate text-xs text-neutral-500">
              {[
                template.showEmployeeCode && employee?.employeeCode
                  ? `Employee no. ${employee.employeeCode}`
                  : "",
                designation,
                department,
              ]
                .filter(Boolean)
                .join(" · ") || "Employee details"}
            </p>
          </div>
          <dl className="grid grid-cols-2 content-center gap-x-4 gap-y-2 border-t border-neutral-200 pt-3 text-xs sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
            {employee?.pfUan && (
              <div>
                <dt className="text-neutral-500">UAN</dt>
                <dd className="mt-0.5 truncate font-medium text-neutral-900">
                  {employee.pfUan}
                </dd>
              </div>
            )}
            {employee?.esicNumber && (
              <div>
                <dt className="text-neutral-500">ESI number</dt>
                <dd className="mt-0.5 truncate font-medium text-neutral-900">
                  {employee.esicNumber}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-neutral-500">Gross salary</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-neutral-900">
                {formatAmount(payslip.grossSalary, template.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Deductions</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-neutral-900">
                {formatAmount(payslip.totalDeductions, template.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Employer PF contribution</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-neutral-900">
                {formatAmount(
                  payslip.employerContributions?.pf ?? 0,
                  template.currency,
                )}
              </dd>
            </div>
          </dl>
        </section>

        <section
          className="grid gap-3 sm:grid-cols-2"
          aria-label="Earnings and deductions"
        >
          {[
            {
              title: "Earnings",
              rows: earnings,
              totalLabel: "Gross salary",
              totalValue: payslip.grossSalary,
            },
            {
              title: "Deductions",
              rows: deductions,
              totalLabel: "Total deductions",
              totalValue: payslip.totalDeductions,
            },
          ].map((table) => (
            <div
              key={table.title}
              className="overflow-hidden rounded-xl border border-neutral-200"
            >
              <h2 className="border-b border-neutral-200 bg-neutral-100 px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-800">
                {table.title}
              </h2>
              <dl className="space-y-2 px-3 py-3 text-xs">
                {table.rows.map(([label, amount]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="truncate text-neutral-600">{label}</dt>
                    <dd className="shrink-0 tabular-nums text-neutral-900">
                      {formatAmount(amount, template.currency)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-neutral-200 pt-2 font-semibold">
                  <dt>{table.totalLabel}</dt>
                  <dd className="shrink-0 tabular-nums">
                    {formatAmount(table.totalValue, template.currency)}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-neutral-900 px-4 py-3 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
              In-hand salary
            </p>
            <p className="mt-0.5 font-heading text-2xl font-semibold">
              {formatAmount(payslip.netSalary, template.currency)}
            </p>
          </div>
          <p className="text-xs text-white/75">
            {formatPayslipPeriod(payslip)}
          </p>
        </section>

        {template.showAttendance && (
          <section
            className="rounded-xl border border-neutral-200 p-3"
            aria-label="Attendance summary"
          >
            <h2 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-600">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{" "}
              Attendance summary
            </h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {attendanceItems.map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg bg-neutral-100 px-2.5 py-2"
                >
                  <dt className="text-[10px] text-neutral-500">{label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">
                    {value ?? 0}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section
          className="rounded-xl border border-neutral-200 p-3"
          aria-label="Leave balance"
        >
          <h2 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-600">
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Leave overview
            ·{" "}
            {typeof payslip.payrollRunId === "string"
              ? "Payroll year"
              : payslip.payrollRunId.year}
          </h2>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["Leave taken this month", payslip.leaveDays],
              ["Yearly entitlement", leaveTotals.allotted],
              ["Carried forward", leaveTotals.carryForwarded],
              ["Used this year", leaveTotals.used],
              ["Available balance", leaveTotals.remaining],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-lg bg-neutral-100 px-2.5 py-2"
              >
                <dt className="text-[10px] text-neutral-500">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">
                  {value ?? 0} days
                </dd>
              </div>
            ))}
          </dl>
          {leaveBalances.length > 0 ? (
            <ul className="mt-2 grid gap-x-4 gap-y-1 border-t border-neutral-200 pt-2 text-[10px] text-neutral-600 sm:grid-cols-2">
              {leaveBalances.slice(0, 8).map((balance) => (
                <li key={balance._id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {lookupName(balance.leaveTypeId, "name") || "Leave"}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {balance.used} used
                    {(balance.carryForwarded ?? 0) > 0 &&
                      ` · ${balance.carryForwarded} carried`}
                    {` · ${balance.remaining} left`}
                  </span>
                </li>
              ))}
              {leaveBalances.length > 8 && (
                <li className="text-neutral-500">
                  + {leaveBalances.length - 8} more leave types included in
                  totals
                </li>
              )}
            </ul>
          ) : (
            <p className="mt-2 border-t border-neutral-200 pt-2 text-[10px] text-neutral-500">
              No yearly leave balance has been configured for this period.
            </p>
          )}
        </section>

        <section
          className="rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2"
          aria-label="Net pay in words"
        >
          <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-neutral-700">
            Amount in words
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-neutral-800">
            {amountInWords(payslip.netSalary, template.currency)}
          </p>
        </section>

        {(template.footerNote ||
          template.companyEmail ||
          template.companyPhone) && (
          <footer className="border-t border-neutral-200 pt-2 text-center text-[10px] leading-4 text-neutral-500">
            {template.footerNote && <p>{template.footerNote}</p>}
            {[template.companyEmail, template.companyPhone].filter(Boolean)
              .length > 0 && (
              <p className="mt-0.5">
                {[template.companyEmail, template.companyPhone]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </footer>
        )}
      </main>
    </motion.article>
  );
};

export default PayslipDocument;
