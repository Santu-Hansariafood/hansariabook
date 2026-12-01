import { useEffect, useMemo, useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Building2, ImagePlus, Save, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField, TextareaField } from "../../components/ui/Field";
import LazyImage from "../../components/ui/LazyImage";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import {
  companyBrandingService,
  type CompanyBranding as CompanyBrandingData,
} from "../../services/companyBrandingService";
import { extractErrorMessage } from "../../utils/errorHandler";

const CompanyBranding = () => {
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();
  const [branding, setBranding] = useState<CompanyBrandingData | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [previewAlignment, setPreviewAlignment] = useState<
    "left" | "center" | "right"
  >("left");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    companyBrandingService
      .get()
      .then(setBranding)
      .catch((loadError: unknown) =>
        setError(extractErrorMessage(loadError)),
      )
      .finally(() => setIsLoading(false));
  }, []);

  const selectedLogoUrl = useMemo(
    () => (logoFile ? URL.createObjectURL(logoFile) : ""),
    [logoFile],
  );
  useEffect(
    () => () => {
      if (selectedLogoUrl) URL.revokeObjectURL(selectedLogoUrl);
    },
    [selectedLogoUrl],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!branding) return;
    if (
      logoFile &&
      (!["image/jpeg", "image/png"].includes(logoFile.type) ||
        logoFile.size > 2 * 1024 * 1024)
    ) {
      setError("Choose a JPEG or PNG logo smaller than 2 MB.");
      return;
    }

    setError("");
    setIsSaving(true);
    const form = new FormData();
    form.append("name", branding.name);
    form.append("tagline", branding.tagline);
    form.append("address", branding.address);
    form.append("email", branding.email);
    form.append("phone", branding.phone);
    form.append("removeLogo", String(removeLogo));
    if (logoFile) form.append("logo", logoFile);

    try {
      const saved = await companyBrandingService.save(form);
      setBranding(saved);
      setLogoFile(null);
      setRemoveLogo(false);
      showToast("Company branding saved.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
        <Spinner /> Loading company branding...
      </div>
    );
  }

  if (!branding) {
    return (
      <div role="alert" className="alert-error">
        {error || "Company branding could not be loaded."}
      </div>
    );
  }

  const previewLogo = removeLogo ? "" : selectedLogoUrl || branding.logoUrl;
  const previewAlignmentClass = {
    left: "flex-row text-left",
    center: "flex-col text-center",
    right: "flex-row-reverse text-right",
  }[previewAlignment];

  return (
    <motion.div
      className="mx-auto max-w-5xl space-y-6"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <header>
        <p className="page-kicker">Company settings</p>
        <h1 className="page-title">Business branding</h1>
        <p className="page-subtitle">
          Set the identity used on payslips, employee letters, appointment
          letters, and meeting invitations.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
        <Card as="form" onSubmit={handleSubmit} className="space-y-5 p-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-secondary-100 text-secondary-800 dark:bg-night-raised dark:text-secondary-200">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                Company identity
              </h2>
              <p className="text-sm text-primary-500 dark:text-ink-muted">
                This profile is shared by your company documents.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-primary-100 bg-primary-50/60 p-3 dark:border-night-line dark:bg-night-raised">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary-500 dark:text-ink-muted">
              Company ID
            </p>
            <p className="mt-1 break-all font-mono text-xs text-primary-700 dark:text-ink-soft">
              {branding.id}
            </p>
          </div>

          <InputField
            label="Business name"
            value={branding.name}
            maxLength={120}
            onChange={(event) =>
              setBranding({ ...branding, name: event.target.value })
            }
            required
          />
          <InputField
            label="Tagline"
            value={branding.tagline}
            maxLength={160}
            hint="Optional. Keep it short so it fits cleanly on documents."
            onChange={(event) =>
              setBranding({ ...branding, tagline: event.target.value })
            }
          />
          <TextareaField
            label="Business address"
            value={branding.address}
            maxLength={500}
            className="min-h-24"
            onChange={(event) =>
              setBranding({ ...branding, address: event.target.value })
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Business email"
              type="email"
              value={branding.email}
              maxLength={254}
              onChange={(event) =>
                setBranding({ ...branding, email: event.target.value })
              }
            />
            <InputField
              label="Business phone"
              value={branding.phone}
              maxLength={40}
              onChange={(event) =>
                setBranding({ ...branding, phone: event.target.value })
              }
            />
          </div>

          <div>
            <label
              htmlFor="company-logo"
              className="block text-sm font-medium text-primary-700 dark:text-ink-soft"
            >
              Business logo
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label
                htmlFor="company-logo"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-primary-200 bg-white px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:border-night-line dark:bg-night-raised dark:text-ink-soft"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Choose logo
              </label>
              <input
                id="company-logo"
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png"
                onChange={(event) => {
                  setLogoFile(event.target.files?.[0] ?? null);
                  setRemoveLogo(false);
                }}
              />
              {logoFile && (
                <span className="max-w-56 truncate text-xs text-primary-600 dark:text-ink-muted">
                  {logoFile.name}
                </span>
              )}
              {branding.logoUrl && !removeLogo && !logoFile && (
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30"
                  onClick={() => setRemoveLogo(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Remove logo
                </button>
              )}
              {removeLogo && (
                <button
                  type="button"
                  className="min-h-10 rounded-xl px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:text-ink-soft dark:hover:bg-night-raised"
                  onClick={() => setRemoveLogo(false)}
                >
                  Keep current logo
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
              Upload a JPEG or PNG up to 2 MB. A transparent PNG works best on
              letterheads.
            </p>
          </div>

          <Button type="submit" isLoading={isSaving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save company branding
          </Button>
        </Card>

        <Card className="h-fit overflow-hidden p-0">
          <div className="bg-primary-950 px-5 py-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-secondary-300">
              Live document header
            </p>
            <motion.div
              layout
              className={`mt-5 flex items-center gap-4 ${previewAlignmentClass}`}
              transition={{
                duration: reduceMotion ? 0 : 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <motion.div
                layout
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-2"
                transition={{
                  duration: reduceMotion ? 0 : 0.3,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {previewLogo ? (
                  <LazyImage
                    src={previewLogo}
                    alt={`${branding.name} logo`}
                    loading="eager"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2
                    className="h-8 w-8 text-primary-400"
                    aria-hidden="true"
                  />
                )}
              </motion.div>
              <motion.div layout className="min-w-0">
                <h2 className="truncate font-heading text-xl font-semibold">
                  {branding.name || "Business name"}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-white/75">
                  {branding.tagline || "Your tagline will appear here"}
                </p>
              </motion.div>
            </motion.div>
            {branding.address && (
              <p className="mt-4 border-t border-white/15 pt-3 text-xs text-white/70">
                {branding.address}
              </p>
            )}
          </div>
          <div className="space-y-3 p-5">
            <div>
              <p className="text-sm font-medium text-primary-800 dark:text-ink">
                Preview alignment
              </p>
              <div
                className="mt-2 flex flex-wrap gap-2"
                role="group"
                aria-label="Preview logo alignment"
              >
                {(["left", "center", "right"] as const).map((alignment) => (
                  <button
                    key={alignment}
                    type="button"
                    aria-pressed={previewAlignment === alignment}
                    onClick={() => setPreviewAlignment(alignment)}
                    className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-night-panel ${
                      previewAlignment === alignment
                        ? "border-primary-800 bg-primary-800 text-white dark:border-secondary-400 dark:bg-secondary-400 dark:text-primary-950"
                        : "border-primary-200 text-primary-700 hover:bg-primary-50 dark:border-night-line dark:text-ink-soft dark:hover:bg-night-raised"
                    }`}
                  >
                    {alignment}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-primary-500 dark:text-ink-muted">
                Preview only. This does not change the layout of generated documents.
              </p>
            </div>
            <p className="text-sm text-primary-600 dark:text-ink-muted">
              This same company profile is used for all generated documents.
              Manage layout and salary statement details in the{" "}
              <Link
                to="/admin/payslip"
                className="font-medium text-primary-800 underline dark:text-ink"
              >
                payslip designer
              </Link>
              .
            </p>
          </div>
        </Card>
      </div>
    </motion.div>
  );
};

export default CompanyBranding;
