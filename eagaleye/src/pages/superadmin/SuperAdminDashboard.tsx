import { useEffect, useState, type FormEvent } from "react";
import {
  Building2,
  Copy,
  Globe2,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCcw,
  Save,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import {
  CheckboxField,
  FieldShell,
  InputField,
  TextareaField,
} from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import LazyImage from "../../components/ui/LazyImage";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { extractErrorMessage } from "../../utils/errorHandler";

interface TenantRecord {
  _id: string;
  name: string;
  tagline?: string;
  slug: string;
  address?: string;
  email?: string;
  phone?: string;
  website?: string;
  logoUrl?: string;
  activeEmployeeCount: number;
  isActive: boolean;
  employeeLimit?: number;
  accessDurationDays?: number;
  accessExpiresAt?: string;
  accessConfigured?: boolean;
  admin?: { name: string; email: string };
  hrUsers?: Array<{ id: string; name: string; email: string }>;
}

interface TenantAccessSettings {
  employeeLimit: string;
  accessDurationDays: string;
}

interface HrAccount {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  tenantIds: string[];
}

const emptyForm = {
  companyName: "",
  companyTagline: "",
  companyAddress: "",
  companyEmail: "",
  companyPhone: "",
  companyWebsite: "",
  adminName: "",
  adminEmail: "",
  employeeLimit: "",
  accessDurationDays: "",
};

const SuperAdminDashboard = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isSuperAdmin = user?.role === "superadmin";
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [hrAccounts, setHrAccounts] = useState<HrAccount[]>([]);
  const [hrAssignments, setHrAssignments] = useState<Record<string, string[]>>(
    {},
  );
  const [savedHrAssignments, setSavedHrAssignments] = useState<
    Record<string, string[]>
  >({});
  const [accessSettings, setAccessSettings] = useState<
    Record<string, TenantAccessSettings>
  >({});
  const [form, setForm] = useState(emptyForm);
  const [companyLogo, setCompanyLogo] = useState<File | null>(null);
  const [logoInputKey, setLogoInputKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savingTenantId, setSavingTenantId] = useState("");
  const [savingAccessTenantId, setSavingAccessTenantId] = useState("");
  const [error, setError] = useState("");
  const [createdAdmin, setCreatedAdmin] = useState<{
    name: string;
    email: string;
    requiresAccessGrant: boolean;
  } | null>(null);

  const loadTenants = async () => {
    try {
      setIsLoading(true);
      const [tenantResponse, hrResponse] = await Promise.all([
        api.get("/api/super-admin/tenants"),
        api.get("/api/super-admin/hr-users"),
      ]);
      const nextTenants: TenantRecord[] = Array.isArray(
        tenantResponse.data.data,
      )
        ? tenantResponse.data.data
        : [];
      const nextHrAccounts: HrAccount[] = Array.isArray(hrResponse.data.data)
        ? hrResponse.data.data
        : [];
      setTenants(nextTenants);
      setHrAccounts(nextHrAccounts);
      setAccessSettings(
        Object.fromEntries(
          nextTenants.map((tenant) => [
            tenant._id,
            {
              employeeLimit: tenant.employeeLimit?.toString() ?? "",
              accessDurationDays: tenant.accessDurationDays?.toString() ?? "",
            },
          ]),
        ),
      );
      const assignments = Object.fromEntries(
        nextTenants.map((tenant) => [
          tenant._id,
          nextHrAccounts
            .filter((hr) => hr.tenantIds.includes(tenant._id))
            .map((hr) => hr.id),
        ]),
      );
      setHrAssignments(assignments);
      setSavedHrAssignments(assignments);
      setError("");
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveHrAssignments = async (tenantId: string) => {
    setError("");
    setSavingTenantId(tenantId);
    try {
      await api.put(`/api/super-admin/tenants/${tenantId}/hr-users`, {
        hrUserIds: hrAssignments[tenantId] ?? [],
      });
      showToast("HR assignments saved.", "success");
      await loadTenants();
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSavingTenantId("");
    }
  };

  const handleSaveTenantAccess = async (tenantId: string) => {
    const settings = accessSettings[tenantId];
    const employeeLimit = Number(settings?.employeeLimit);
    const accessDurationDays = Number(settings?.accessDurationDays);
    if (
      !Number.isSafeInteger(employeeLimit) ||
      employeeLimit < 1 ||
      employeeLimit > 1000000 ||
      !Number.isSafeInteger(accessDurationDays) ||
      accessDurationDays < 1 ||
      accessDurationDays > 36500
    ) {
      setError("Enter a whole-number employee limit and access duration in days.");
      return;
    }

    setError("");
    setSavingAccessTenantId(tenantId);
    try {
      await api.put(`/api/super-admin/tenants/${tenantId}/access`, {
        employeeLimit,
        accessDurationDays,
      });
      showToast("Company access granted or renewed.", "success");
      await loadTenants();
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSavingAccessTenantId("");
    }
  };

  const toggleHrAssignment = (tenantId: string, hrUserId: string) => {
    setHrAssignments((current) => {
      const assigned = current[tenantId] ?? [];
      return {
        ...current,
        [tenantId]: assigned.includes(hrUserId)
          ? assigned.filter((id) => id !== hrUserId)
          : [...assigned, hrUserId],
      };
    });
  };

  const hasAssignmentChanges = (tenantId: string) => {
    const selected = [...(hrAssignments[tenantId] ?? [])].sort();
    const saved = [...(savedHrAssignments[tenantId] ?? [])].sort();
    return (
      selected.length !== saved.length ||
      selected.some((id, index) => id !== saved[index])
    );
  };

  useEffect(() => {
    void loadTenants();
  }, []);

  const handleCreateTenant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (
      isSuperAdmin &&
      (!Number.isSafeInteger(Number(form.employeeLimit)) ||
        Number(form.employeeLimit) < 1 ||
        Number(form.employeeLimit) > 1000000 ||
        !Number.isSafeInteger(Number(form.accessDurationDays)) ||
        Number(form.accessDurationDays) < 1 ||
        Number(form.accessDurationDays) > 36500)
    ) {
      setError("Enter a whole-number employee limit and access duration in days.");
      return;
    }
    if (
      companyLogo &&
      (!["image/jpeg", "image/png"].includes(companyLogo.type) ||
        companyLogo.size > 2 * 1024 * 1024)
    ) {
      setError("Choose a JPEG or PNG logo smaller than 2 MB.");
      return;
    }
    setIsSubmitting(true);
    try {
      const companyData = new FormData();
      companyData.append("tenantName", form.companyName);
      companyData.append("companyTagline", form.companyTagline);
      companyData.append("companyAddress", form.companyAddress);
      companyData.append("companyEmail", form.companyEmail);
      companyData.append("companyPhone", form.companyPhone);
      companyData.append("companyWebsite", form.companyWebsite);
      companyData.append("adminName", form.adminName);
      companyData.append("adminEmail", form.adminEmail);
      if (isSuperAdmin) {
        companyData.append("employeeLimit", form.employeeLimit);
        companyData.append("accessDurationDays", form.accessDurationDays);
      }
      if (companyLogo) companyData.append("companyLogo", companyLogo);
      const response = await api.post(
        "/api/super-admin/tenants",
        companyData,
      );
      const admin = response.data.data.admin;
      setCreatedAdmin({
        name: admin.name,
        email: admin.email,
        requiresAccessGrant: !isSuperAdmin,
      });
      setForm(emptyForm);
      setCompanyLogo(null);
      setLogoInputKey((key) => key + 1);
      showToast(
        isSuperAdmin
          ? "Company registered and access granted."
          : "Company registered; Super Admin must grant access before login.",
        "success",
      );
      await loadTenants();
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyAdminLogin = async () => {
    if (!createdAdmin) return;
    try {
      await navigator.clipboard.writeText(createdAdmin.email);
      showToast("Administrator email copied.", "success");
    } catch {
      showToast(
        "Clipboard access failed. Copy the email from this card instead.",
        "error",
      );
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="page-kicker">
            {isSuperAdmin ? "Platform" : "Company administration"}
          </p>
          <h1 className="page-title">
            {isSuperAdmin ? "Company management" : "Manage your companies"}
          </h1>
          <p className="page-subtitle">
            {isSuperAdmin
              ? "Register companies and administrators, then assign HR accounts to one or more companies. Employee and company data stays isolated."
              : "Manage your current company and companies you create. Assign HR only to companies within your management scope."}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={isLoading}
          onClick={() => void loadTenants()}
        >
          <RefreshCcw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {createdAdmin && (
        <Card className="border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-500/30 dark:bg-emerald-950/40">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold text-emerald-900 dark:text-emerald-100">
                  Company administrator registered
                </h2>
                <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
                  {createdAdmin.requiresAccessGrant
                    ? `${createdAdmin.name} can sign in after Super Admin configures company access.`
                    : `${createdAdmin.name} can sign in using a one-time code sent to their email address.`}
                </p>
                <p className="mt-2 break-all text-sm font-medium text-emerald-950 dark:text-emerald-100">
                  {createdAdmin.email}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void copyAdminLogin()}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy email
            </Button>
          </div>
        </Card>
      )}

      {!isLoading && tenants.length > 0 && (
        <section
          aria-label="Company overview"
          className="grid gap-3 sm:grid-cols-3"
        >
          <Card className="flex items-center gap-3 p-4">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Companies
              </p>
              <p className="mt-1 text-2xl font-semibold text-primary-900 dark:text-ink">
                {tenants.length}
              </p>
            </div>
          </Card>
          <Card className="flex items-center gap-3 p-4">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Active companies
              </p>
              <p className="mt-1 text-2xl font-semibold text-primary-900 dark:text-ink">
                {tenants.filter((tenant) => tenant.isActive).length}
              </p>
            </div>
          </Card>
          <Card className="flex items-center gap-3 p-4">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary-500 dark:text-ink-muted">
                Active employees
              </p>
              <p className="mt-1 text-2xl font-semibold text-primary-900 dark:text-ink">
                {tenants.reduce(
                  (total, tenant) => total + tenant.activeEmployeeCount,
                  0,
                )}
              </p>
            </div>
          </Card>
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.2fr)]">
        <Card as="form" onSubmit={handleCreateTenant} className="space-y-5 p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary-100 text-secondary-800 dark:bg-night-raised dark:text-secondary-200">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="page-kicker">Register company</p>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                New company
              </h2>
            </div>
          </div>

          <InputField
            label="Company name"
            autoComplete="organization"
            maxLength={120}
            value={form.companyName}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                companyName: event.target.value,
              }))
            }
            required
          />
          <InputField
            label="Company tagline"
            maxLength={160}
            value={form.companyTagline}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                companyTagline: event.target.value,
              }))
            }
            hint="Optional. Keep it short for a clean document header."
          />
          <TextareaField
            label="Company address"
            autoComplete="street-address"
            maxLength={500}
            className="min-h-24"
            value={form.companyAddress}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                companyAddress: event.target.value,
              }))
            }
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Company email"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={form.companyEmail}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  companyEmail: event.target.value,
                }))
              }
            />
            <InputField
              label="Company phone"
              type="tel"
              autoComplete="tel"
              maxLength={40}
              value={form.companyPhone}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  companyPhone: event.target.value,
                }))
              }
            />
          </div>

          <InputField
            label="Company website"
            type="url"
            autoComplete="url"
            maxLength={200}
            placeholder="https://example.com"
            value={form.companyWebsite}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                companyWebsite: event.target.value,
              }))
            }
          />

          {isSuperAdmin && (
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                label="Employee limit"
                type="number"
                min={1}
                max={1000000}
                step={1}
                value={form.employeeLimit}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    employeeLimit: event.target.value,
                  }))
                }
                required
              />
              <InputField
                label="Access duration (days)"
                type="number"
                min={1}
                max={36500}
                step={1}
                value={form.accessDurationDays}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    accessDurationDays: event.target.value,
                  }))
                }
                required
              />
            </div>
          )}

          <FieldShell
            label="Company logo"
            hint="Optional JPEG or PNG; maximum 2 MB."
          >
            <input
              key={logoInputKey}
              className="field mt-1.5"
              type="file"
              accept="image/jpeg,image/png"
              onChange={(event) =>
                setCompanyLogo(event.target.files?.[0] ?? null)
              }
            />
            {companyLogo && (
              <p className="mt-2 truncate text-xs text-primary-600 dark:text-ink-muted">
                Selected: {companyLogo.name}
              </p>
            )}
          </FieldShell>

          <div className="border-t border-primary-100 pt-5 dark:border-night-line">
            <div className="mb-4 flex items-center gap-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-primary-900 dark:text-ink">
                  First company administrator
                </h3>
                <p className="text-xs text-primary-500 dark:text-ink-muted">
                  {isSuperAdmin
                    ? "They will sign in with a one-time email code."
                    : "A Super Admin must grant company access before they can sign in."}
                </p>
              </div>
            </div>
            <div className="space-y-4">
              <InputField
                label="Admin full name"
                autoComplete="name"
                maxLength={120}
                value={form.adminName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    adminName: event.target.value,
                  }))
                }
                required
              />
              <InputField
                label="Admin email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={form.adminEmail}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    adminEmail: event.target.value,
                  }))
                }
                required
              />
            </div>
          </div>

          <Button type="submit" isLoading={isSubmitting} fullWidth>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Register company
          </Button>
        </Card>

        <section className="space-y-4" aria-labelledby="managed-companies-title">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="page-kicker">Company portfolio</p>
              <h2
                id="managed-companies-title"
                className="font-heading text-xl font-semibold text-primary-900 dark:text-ink"
              >
                Managed companies
              </h2>
            </div>
            {!isLoading && (
              <span className="rounded-full bg-primary-100 px-3 py-1 text-xs font-semibold text-primary-800 dark:bg-night-raised dark:text-ink-soft">
                {tenants.length} {tenants.length === 1 ? "company" : "companies"}
              </span>
            )}
          </div>

          {isLoading ? (
            <Card className="p-5">
              <div
                role="status"
                className="flex items-center gap-3 text-sm text-primary-500 dark:text-ink-muted"
              >
                <Spinner />
                Loading companies and HR accounts...
              </div>
            </Card>
          ) : tenants.length === 0 ? (
            <Card className="p-0">
              <EmptyState
                icon={Building2}
                title="No companies yet"
                description="Register a company using the form to get started."
              />
            </Card>
          ) : (
            tenants.map((tenant) => {
              const assignedHrIds = hrAssignments[tenant._id] ?? [];
              const canSaveAssignments = hasAssignmentChanges(tenant._id);
              const accessExpiresAt = tenant.accessExpiresAt
                ? new Date(tenant.accessExpiresAt)
                : null;
              const isAccessExpired =
                accessExpiresAt !== null &&
                accessExpiresAt.getTime() <= Date.now();
              const tenantAccessSettings = accessSettings[tenant._id] ?? {
                employeeLimit: "",
                accessDurationDays: "",
              };

              return (
                <Card
                  key={tenant._id}
                  className="overflow-hidden p-0"
                >
                  <div className="border-b border-primary-100 bg-primary-50/50 px-5 py-4 dark:border-night-line dark:bg-night-raised/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-primary-100 bg-white p-2 dark:border-night-line dark:bg-night-panel">
                          {tenant.logoUrl ? (
                            <LazyImage
                              src={tenant.logoUrl}
                              alt={`${tenant.name} logo`}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <Building2
                              className="h-7 w-7 text-primary-400 dark:text-ink-muted"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                            {tenant.name}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-primary-500 dark:text-ink-muted">
                            {tenant.slug}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                          tenant.isActive
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                            : "bg-primary-200 text-primary-700 dark:bg-night-panel dark:text-ink-muted"
                        }`}
                      >
                        {tenant.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    {tenant.tagline && (
                      <p className="mt-3 text-sm text-primary-700 dark:text-ink-soft">
                        {tenant.tagline}
                      </p>
                    )}
                  </div>

                  <div className="space-y-5 p-5">
                    {(tenant.address ||
                      tenant.email ||
                      tenant.phone ||
                      tenant.website) && (
                      <dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
                        {tenant.address && (
                          <div className="sm:col-span-2">
                            <dt className="flex items-center gap-1.5 text-xs font-medium text-primary-500 dark:text-ink-muted">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              Address
                            </dt>
                            <dd className="mt-1 break-words text-primary-800 dark:text-ink-soft">
                              {tenant.address}
                            </dd>
                          </div>
                        )}
                        {tenant.email && (
                          <div className="min-w-0">
                            <dt className="flex items-center gap-1.5 text-xs font-medium text-primary-500 dark:text-ink-muted">
                              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                              Company email
                            </dt>
                            <dd className="mt-1 break-words text-primary-800 dark:text-ink-soft">
                              {tenant.email}
                            </dd>
                          </div>
                        )}
                        {tenant.phone && (
                          <div className="min-w-0">
                            <dt className="flex items-center gap-1.5 text-xs font-medium text-primary-500 dark:text-ink-muted">
                              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              Company phone
                            </dt>
                            <dd className="mt-1 break-words text-primary-800 dark:text-ink-soft">
                              {tenant.phone}
                            </dd>
                          </div>
                        )}
                        {tenant.website && (
                          <div className="min-w-0 sm:col-span-2">
                            <dt className="flex items-center gap-1.5 text-xs font-medium text-primary-500 dark:text-ink-muted">
                              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Website
                            </dt>
                            <dd className="mt-1 break-all">
                              <a
                                className="font-medium text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-900 dark:text-ink-soft dark:decoration-night-line dark:hover:text-ink"
                                href={tenant.website}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {tenant.website}
                              </a>
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 dark:border-sky-900/50 dark:bg-sky-950/30">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
                          <Users className="h-4 w-4" aria-hidden="true" />
                          Active employees
                        </p>
                        <p className="mt-2 text-2xl font-semibold text-sky-950 dark:text-sky-100">
                          {tenant.activeEmployeeCount}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-primary-100 bg-primary-50/60 p-4 dark:border-night-line dark:bg-night-raised/50">
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary-600 dark:text-ink-muted">
                          <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                          Company administrator
                        </p>
                        <p className="mt-2 truncate text-sm font-semibold text-primary-900 dark:text-ink">
                          {tenant.admin?.name ?? "Not assigned"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-primary-500 dark:text-ink-muted">
                          {tenant.admin?.email ?? "No administrator email"}
                        </p>
                      </div>
                    </div>

                    <section
                      className="rounded-2xl border border-primary-100 bg-primary-50/50 p-4 dark:border-night-line dark:bg-night-raised/40"
                      aria-label={`Employee limit and access duration for ${tenant.name}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary-700 dark:bg-night-panel dark:text-ink-soft">
                          <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-semibold text-primary-900 dark:text-ink">
                            Company access
                          </h4>
                          <p className="mt-1 text-xs leading-5 text-primary-600 dark:text-ink-muted">
                            {tenant.accessConfigured === false
                              ? "Pending Super Admin setup; company users cannot log in or add employees."
                              : isAccessExpired
                                ? `Expired on ${accessExpiresAt?.toLocaleDateString()}. Company users cannot log in or add employees.`
                                : accessExpiresAt
                                  ? `Expires on ${accessExpiresAt.toLocaleDateString()}.`
                                  : "Existing access has no expiry configured."}
                            {" "}Active employees: {tenant.activeEmployeeCount} /{" "}
                            {tenant.employeeLimit ?? "No limit"}.
                          </p>
                        </div>
                      </div>
                      {isSuperAdmin && (
                        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                          <InputField
                            label="Employee limit"
                            type="number"
                            min={1}
                            max={1000000}
                            step={1}
                            value={tenantAccessSettings.employeeLimit}
                            onChange={(event) =>
                              setAccessSettings((current) => ({
                                ...current,
                                [tenant._id]: {
                                  ...tenantAccessSettings,
                                  employeeLimit: event.target.value,
                                },
                              }))
                            }
                          />
                          <InputField
                            label="Access duration (days)"
                            type="number"
                            min={1}
                            max={36500}
                            step={1}
                            value={tenantAccessSettings.accessDurationDays}
                            onChange={(event) =>
                              setAccessSettings((current) => ({
                                ...current,
                                [tenant._id]: {
                                  ...tenantAccessSettings,
                                  accessDurationDays: event.target.value,
                                },
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            isLoading={savingAccessTenantId === tenant._id}
                            disabled={
                              Boolean(savingAccessTenantId) ||
                              Boolean(savingTenantId)
                            }
                            onClick={() =>
                              void handleSaveTenantAccess(tenant._id)
                            }
                          >
                            <Save className="h-4 w-4" aria-hidden="true" />
                            {tenant.accessConfigured === false || isAccessExpired
                              ? "Grant access"
                              : "Save / renew"}
                          </Button>
                        </div>
                      )}
                      {isSuperAdmin && (
                        <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
                          Saving grants access from today for the selected number of days. Re-saving renews it from today.
                        </p>
                      )}
                    </section>

                    <section
                      className="rounded-2xl border border-primary-100 bg-primary-50/50 p-4 dark:border-night-line dark:bg-night-raised/40"
                      aria-label={`HR access for ${tenant.name}`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary-700 dark:bg-night-panel dark:text-ink-soft">
                            <Users className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <h4 className="text-sm font-semibold text-primary-900 dark:text-ink">
                              HR access
                            </h4>
                            <p className="mt-0.5 text-xs leading-5 text-primary-500 dark:text-ink-muted">
                              {isSuperAdmin
                                ? "Choose which HR accounts can manage this company."
                                : "Choose HR accounts from companies in your management scope."}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          isLoading={savingTenantId === tenant._id}
                          disabled={
                            Boolean(savingTenantId) || !canSaveAssignments
                          }
                          onClick={() =>
                            void handleSaveHrAssignments(tenant._id)
                          }
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          {canSaveAssignments
                            ? `Save ${assignedHrIds.length} selected`
                            : "Assignments saved"}
                        </Button>
                      </div>

                      {hrAccounts.length > 0 ? (
                        <div className="mt-4 grid gap-2 sm:grid-cols-2">
                          {hrAccounts.map((hr) => (
                            <div
                              key={hr.id}
                              className="rounded-xl border border-primary-100 bg-white p-3 dark:border-night-line dark:bg-night-panel"
                            >
                              <CheckboxField
                                label={hr.name}
                                description={`${hr.email}${hr.isActive ? "" : " · Inactive"}`}
                                checked={assignedHrIds.includes(hr.id)}
                                disabled={Boolean(savingTenantId)}
                                onChange={() =>
                                  toggleHrAssignment(tenant._id, hr.id)
                                }
                                className="shrink-0"
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-primary-200 bg-white/70 p-4 dark:border-night-line dark:bg-night-panel/70">
                          <p className="text-sm font-medium text-primary-800 dark:text-ink-soft">
                            No HR accounts available yet.
                          </p>
                          {isSuperAdmin ? (
                            <p className="mt-1 text-xs leading-5 text-primary-500 dark:text-ink-muted">
                              An administrator must register HR from a
                              company&apos;s HR Accounts page before they can
                              be assigned.
                            </p>
                          ) : (
                            <Link
                              to="/admin/hr"
                              className="mt-2 inline-flex text-sm font-medium text-primary-700 underline underline-offset-2 hover:text-primary-900 dark:text-ink-soft dark:hover:text-ink"
                            >
                              Register an HR account
                            </Link>
                          )}
                        </div>
                      )}
                    </section>
                  </div>
                </Card>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
};

export default SuperAdminDashboard;
