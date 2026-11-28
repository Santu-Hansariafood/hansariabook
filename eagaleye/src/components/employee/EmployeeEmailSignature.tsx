import { useEffect, useState } from "react";
import { Check, Copy, Mail, Send, X } from "lucide-react";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { CheckboxField } from "../ui/Field";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Employee } from "../../types";

interface EmployeeEmailSignatureProps {
  employee: Employee;
  onClose: () => void;
}

interface EmailSignaturePreview {
  to: string;
  subject: string;
  html: string;
  signatureHtml: string;
  signatureText: string;
}

const EmployeeEmailSignature = ({
  employee,
  onClose,
}: EmployeeEmailSignatureProps) => {
  const { showToast } = useToast();
  const [preview, setPreview] = useState<EmailSignaturePreview | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isCopying, setIsCopying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [hasSent, setHasSent] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");
    api
      .post(`/api/employees/${employee._id}/email-signature/preview`)
      .then((response) => {
        if (active) setPreview(response.data.data as EmailSignaturePreview);
      })
      .catch((previewError) => {
        if (active) setError(extractErrorMessage(previewError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employee._id]);

  const copySignature = async () => {
    if (!preview) return;
    setIsCopying(true);
    setError("");
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("HTML signature copy is not supported by this browser");
      }
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([preview.signatureHtml], {
            type: "text/html",
          }),
          "text/plain": new Blob([preview.signatureText], {
            type: "text/plain",
          }),
        }),
      ]);
      showToast("Email signature copied.", "success");
    } catch (copyError) {
      setError(extractErrorMessage(copyError));
    } finally {
      setIsCopying(false);
    }
  };

  const sendSignature = async () => {
    if (!preview || !hasReviewed || !preview.to) return;
    setIsSending(true);
    setError("");
    try {
      const response = await api.post(
        `/api/employees/${employee._id}/email-signature`,
      );
      showToast(response.data.message ?? "Email signature sent.", "success");
      setHasSent(true);
      setHasReviewed(false);
    } catch (sendError) {
      setError(extractErrorMessage(sendError));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Card
      as="section"
      aria-labelledby="employee-email-signature-title"
      className="space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="employee-email-signature-title"
            className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
          >
            Email signature · {employee.name}
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            Preview, copy the signature, or email it to the employee after
            reviewing.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          aria-label="Close email signature"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {isLoading && (
        <p className="text-sm text-primary-500 dark:text-ink-muted">
          Preparing signature preview…
        </p>
      )}

      {preview && (
        <>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p>
              <span className="font-semibold text-primary-700 dark:text-ink-soft">
                To:{" "}
              </span>
              <span className="text-primary-600 dark:text-ink-muted">
                {preview.to || "No employee email on file"}
              </span>
            </p>
            <p>
              <span className="font-semibold text-primary-700 dark:text-ink-soft">
                Subject:{" "}
              </span>
              <span className="text-primary-600 dark:text-ink-muted">
                {preview.subject}
              </span>
            </p>
          </div>

          <iframe
            title={`${employee.name} email signature email preview`}
            srcDoc={preview.html}
            sandbox=""
            className="h-64 w-full rounded-xl border border-primary-100 bg-white dark:border-night-line"
          />

          <CheckboxField
            label="I reviewed this signature and approve emailing it to the employee."
            checked={hasReviewed}
            onChange={(event) => setHasReviewed(event.target.checked)}
            disabled={isLoading || isSending}
          />
        </>
      )}

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          isLoading={isCopying}
          disabled={!preview || isLoading || isSending}
          onClick={() => void copySignature()}
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copy signature
        </Button>
        <Button
          type="button"
          isLoading={isSending}
          disabled={
            !preview?.to ||
            !hasReviewed ||
            hasSent ||
            isLoading ||
            isCopying
          }
          onClick={() => void sendSignature()}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <Mail className="h-4 w-4" aria-hidden="true" />
          Send to employee
        </Button>
        {hasSent && (
          <p
            role="status"
            className="text-sm font-medium text-emerald-700 dark:text-emerald-300"
          >
            Signature email sent to {preview?.to}.
          </p>
        )}

        {hasReviewed && !hasSent && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4" aria-hidden="true" />
            Ready to send
          </span>
        )}
      </div>
    </Card>
  );
};

export default EmployeeEmailSignature;
