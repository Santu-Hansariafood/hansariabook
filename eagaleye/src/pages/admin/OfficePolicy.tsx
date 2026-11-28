import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { FileText, Mail, Upload } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import {
  CheckboxField,
  InputField,
  TextareaField,
} from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { officePolicyService } from "../../services/holidayService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { OfficePolicy as OfficePolicyRecord } from "../../types";

const OfficePolicy = () => {
  const { showToast } = useToast();
  const [policy, setPolicy] = useState<OfficePolicyRecord | null>(null);
  const [policyText, setPolicyText] = useState("");
  const [policyPdf, setPolicyPdf] = useState<File | null>(null);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadPolicy = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await officePolicyService.get();
      setPolicy(result.policy);
      setPolicyText(result.policy?.content ?? "");
      setEmailConfigured(result.emailConfigured);
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPolicy();
  }, []);

  const handlePdfChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setPolicyPdf(null);
      return;
    }
    if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file for the office policy.");
      event.target.value = "";
      setPolicyPdf(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("The office policy PDF must be 5 MB or smaller.");
      event.target.value = "";
      setPolicyPdf(null);
      return;
    }
    setError("");
    setPolicyPdf(file);
  };

  const savePolicy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("content", policyText);
      formData.append("sendEmail", String(sendEmail));
      if (policyPdf) formData.append("policyPdf", policyPdf);
      const result = await officePolicyService.save(formData);
      setPolicy(result.policy);
      setEmailConfigured(result.emailConfigured ?? emailConfigured);
      setPolicyPdf(null);
      setSendEmail(false);
      showToast(result.message, "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const overviewPoints =
    policy?.content.split(/\r?\n/).filter(Boolean) ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <p className="page-kicker">Workspace settings</p>
        <h1 className="page-title">Office policy</h1>
        <p className="page-subtitle max-w-2xl">
          Upload the official policy PDF, write a clear point-by-point overview,
          and choose whether to email it to active employees.
        </p>
      </header>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : (
        <div className="space-y-6">
          <Card className="space-y-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                  Policy document and overview
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  Add one policy point per line. The PDF is stored privately and
                  attached when you choose to send the policy by email.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-50 px-4 py-3 dark:bg-night-raised">
              <span className="text-sm font-medium text-primary-700 dark:text-ink-soft">
                {policy
                  ? `Published · Version ${policy.version}`
                  : "Not published"}
              </span>
              {policy && (
                <span className="text-xs text-primary-500 dark:text-ink-muted">
                  Updated {new Date(policy.updatedAt).toLocaleDateString("en-IN")}
                </span>
              )}
            </div>

            <form
              className="space-y-5"
              onSubmit={(event) => void savePolicy(event)}
            >
              <TextareaField
                id="office-policy"
                label="Policy overview points"
                hint="Enter one point per line. Numbering and leading dashes are optional."
                className="min-h-64"
                value={policyText}
                onChange={(event) => setPolicyText(event.target.value)}
                maxLength={10000}
                required
                aria-describedby="policy-character-count"
              />
              <p
                id="policy-character-count"
                className="text-right text-xs text-primary-400 dark:text-ink-faint"
              >
                {policyText.length.toLocaleString("en-IN")} / 10,000 characters
              </p>

              <InputField
                id="office-policy-pdf"
                label={
                  policy?.pdfFilename
                    ? `Replace policy PDF (current: ${policy.pdfFilename})`
                    : "Upload policy PDF"
                }
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfChange}
                required={!policy?.pdfUrl}
                hint={
                  policyPdf
                    ? `${policyPdf.name} · ${(policyPdf.size / 1024 / 1024).toFixed(2)} MB`
                    : "PDF only, maximum 5 MB."
                }
              />

              <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-4 dark:border-night-line dark:bg-night-raised">
                <CheckboxField
                  label="Email the policy to active employees"
                  description={
                    emailConfigured
                      ? "Each active employee with an email address will receive the overview and the PDF as an attachment."
                      : "Email delivery is unavailable until SMTP is configured."
                  }
                  checked={sendEmail}
                  disabled={!emailConfigured}
                  onChange={(event) => setSendEmail(event.target.checked)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" isLoading={saving}>
                  {sendEmail ? (
                    <>
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Save and email policy
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      Save policy
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Card>

          {policy && (
            <section className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Employee overview
                  </h2>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    The policy points included in employee notifications.
                  </p>
                </div>
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-primary-700 dark:text-ink-soft">
                  {overviewPoints.map((point, index) => (
                    <li key={`${index}-${point}`}>{point}</li>
                  ))}
                </ol>
              </Card>

              <Card className="space-y-4">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                    Uploaded policy PDF
                  </h2>
                  <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                    {policy.pdfFilename ?? "Current policy document"}
                  </p>
                </div>
                {policy.pdfUrl ? (
                  <iframe
                    title="Office policy PDF preview"
                    src={policy.pdfUrl}
                    className="h-[32rem] w-full rounded-xl border border-primary-100 dark:border-night-line"
                  />
                ) : (
                  <p className="text-sm text-primary-500 dark:text-ink-muted">
                    Upload a PDF to preview the full policy document.
                  </p>
                )}
              </Card>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default OfficePolicy;
