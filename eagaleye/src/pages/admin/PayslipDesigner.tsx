import { useEffect, useMemo, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { Building2, Palette, Save } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import {
  CheckboxField,
  InputField,
  TextareaField,
} from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import LazyImage from "../../components/ui/LazyImage";
import PayslipDocument from "../../components/payslip/PayslipDocument";
import { useToast } from "../../context/ToastContext";
import {
  defaultPayslipTemplate,
  payslipTemplateService,
} from "../../services/payslipTemplateService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Payslip, PayslipTemplate } from "../../types";

const samplePayslip: Payslip = {
  _id: "preview",
  tenantId: "preview",
  payrollRunId: { _id: "run", month: 9, year: 2026 },
  employeeId: {
    _id: "emp",
    name: "Aanya Mehra",
    employeeCode: "HO-1042",
    designationId: { _id: "d", title: "Product Designer" },
    departmentId: { _id: "dep", name: "Studio" },
    pfUan: "101234567890",
    esicNumber: "ESI-1042",
  },
  presentDays: 21,
  absentDays: 1,
  leaveDays: 2,
  leaveBalances: [
    {
      _id: "leave-1",
      leaveTypeId: { _id: "type-1", name: "Casual leave" },
      allotted: 12,
      used: 3,
      remaining: 9,
    },
    {
      _id: "leave-2",
      leaveTypeId: { _id: "type-2", name: "Sick leave" },
      allotted: 8,
      used: 1,
      remaining: 7,
    },
  ],
  lopDays: 1,
  overtimeHours: 4,
  grossSalary: 84250,
  totalDeductions: 6850,
  netSalary: 77400,
  earnings: {
    basic: 42000,
    hra: 16800,
    conveyance: 3200,
    specialAllowance: 22250,
  },
  deductions: { pf: 5040, esi: 610, pt: 200 },
  employerContributions: { pf: 5040 },
  isActive: true,
  createdAt: new Date().toISOString(),
};

const PayslipDesigner = () => {
  const { showToast } = useToast();
  const [template, setTemplate] = useState<PayslipTemplate>(
    defaultPayslipTemplate,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    payslipTemplateService
      .get()
      .then(setTemplate)
      .catch((loadError) => setError(extractErrorMessage(loadError)))
      .finally(() => setIsLoading(false));
  }, []);

  const previewTemplate = useMemo(() => template, [template]);

  const updateField = <K extends keyof PayslipTemplate>(
    key: K,
    value: PayslipTemplate[K],
  ) => {
    setTemplate((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    try {
      const saved = await payslipTemplateService.save(template);
      setTemplate(saved);
      showToast("Payslip template saved.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
        <Spinner /> Loading template...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="page-kicker">Administration</p>
        <h1 className="page-title">Payslip designer</h1>
        <p className="page-subtitle">
          Company identity is managed centrally and used across your documents.
          Customize payslip layout and statement details here.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <Card as="section" className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary-100 dark:bg-night-raised text-secondary-800 dark:text-secondary-200">
                <Palette className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                  Company identity
                </h2>
                <p className="text-sm text-primary-500 dark:text-ink-muted">
                  Shared identity for payslips, letters, and invitations.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4 rounded-xl border border-primary-100 bg-primary-50/60 p-4 dark:border-night-line dark:bg-night-raised">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1">
                {template.logoUrl ? (
                  <LazyImage
                    src={template.logoUrl}
                    alt={`${template.companyName} logo`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2
                    className="h-7 w-7 text-primary-400"
                    aria-hidden="true"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                  {template.companyName}
                </h3>
                {template.companyTagline && (
                  <p className="mt-0.5 text-sm text-primary-600 dark:text-ink-muted">
                    {template.companyTagline}
                  </p>
                )}
                <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
                  {[template.companyAddress, template.companyEmail, template.companyPhone]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Link
                to="/admin/branding"
                className="shrink-0 text-sm font-medium text-primary-700 underline dark:text-ink-soft"
              >
                Edit brand
              </Link>
            </div>
          </Card>

          <Card variant="input" as="section" className="space-y-4">
            <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
              Payslip layout
            </h2>
            <InputField
              label="Document title"
              value={template.documentTitle}
              onChange={(event) =>
                updateField("documentTitle", event.target.value)
              }
            />
            <p className="text-sm text-primary-500 dark:text-ink-muted">
              The payslip prints in black and white — only the logo keeps its
              colour.
            </p>
            <InputField
              label="Currency code"
              value={template.currency}
              onChange={(event) =>
                updateField("currency", event.target.value.toUpperCase())
              }
              maxLength={8}
            />
            <TextareaField
              label="Footer note"
              className="min-h-24"
              value={template.footerNote}
              onChange={(event) =>
                updateField("footerNote", event.target.value)
              }
            />
            <CheckboxField
              label="Show employee code"
              checked={template.showEmployeeCode}
              onChange={(event) =>
                updateField("showEmployeeCode", event.target.checked)
              }
            />
            <CheckboxField
              label="Show attendance summary"
              checked={template.showAttendance}
              onChange={(event) =>
                updateField("showAttendance", event.target.checked)
              }
            />
            <Button type="submit" isLoading={isSaving}>
              <Save className="h-4 w-4" aria-hidden="true" /> Save template
            </Button>
          </Card>
        </motion.form>

        <div className="xl:sticky xl:top-24 xl:self-start">
          <p className="mb-3 text-sm text-primary-500 dark:text-ink-muted">
            Live preview
          </p>
          <PayslipDocument payslip={samplePayslip} template={previewTemplate} />
        </div>
      </div>
    </div>
  );
};

export default PayslipDesigner;
