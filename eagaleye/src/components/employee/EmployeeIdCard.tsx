import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { IdCard, Printer, Upload, UserRound, X } from "lucide-react";
import JsBarcode from "jsbarcode";
import Button from "../ui/Button";
import LazyImage from "../ui/LazyImage";
import {
  companyBrandingService,
  type CompanyBranding,
} from "../../services/companyBrandingService";
import type { Employee } from "../../types";

interface EmployeeIdCardProps {
  employee: Employee;
  designation: string;
  department: string;
  branch: string;
  onClose: () => void;
}

const cardStyle = {
  width: "85.6mm",
  height: "53.98mm",
};

const formatDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString() : "—";

const EmployeeIdCard = ({
  employee,
  designation,
  department,
  branch,
  onClose,
}: EmployeeIdCardProps) => {
  const [branding, setBranding] = useState<CompanyBranding | null>(null);
  const [brandingError, setBrandingError] = useState("");
  const [photoUrl, setPhotoUrl] = useState(employee.profilePhoto ?? "");
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const [logoUnavailable, setLogoUnavailable] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [printError, setPrintError] = useState("");
  const [barcodeError, setBarcodeError] = useState("");
  const [barcodeReady, setBarcodeReady] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const barcodeRef = useRef<SVGSVGElement>(null);
  const printAreaRef = useRef<HTMLDivElement>(null);
  const photoObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    companyBrandingService
      .get()
      .then((result) => {
        if (isCurrent) setBranding(result);
      })
      .catch(() => {
        if (isCurrent) {
          setBrandingError("Company details could not be loaded. Try again.");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (!barcodeRef.current) return;
    setBarcodeReady(false);
    try {
      JsBarcode(barcodeRef.current, employee.employeeCode, {
        format: "CODE128",
        width: 1.4,
        height: 28,
        displayValue: false,
        margin: 0,
      });
      setBarcodeError("");
      setBarcodeReady(true);
    } catch {
      setBarcodeError("The employee code could not be encoded as a barcode.");
    }
  }, [branding, employee.employeeCode]);

  useEffect(
    () => () => {
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
      }
    },
    [],
  );

  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setPhotoError("Choose a JPEG, PNG, or WebP photo smaller than 5 MB.");
      event.target.value = "";
      return;
    }
    if (photoObjectUrlRef.current) {
      URL.revokeObjectURL(photoObjectUrlRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    photoObjectUrlRef.current = previewUrl;
    setPhotoUrl(previewUrl);
    setPhotoUnavailable(false);
    setPhotoError("");
    setPrintError("");
  };

  const handlePrint = async () => {
    if (!branding || !barcodeReady || barcodeError) {
      setPrintError("Company details and barcode must be ready before printing.");
      return;
    }
    const photo = printAreaRef.current?.querySelector<HTMLImageElement>(
      "[data-id-card-photo]",
    );

    setIsPrinting(true);
    setPrintError("");
    try {
      if (photo) {
        if (!photo.complete) {
          await new Promise<void>((resolve, reject) => {
            photo.onload = () => resolve();
            photo.onerror = () =>
              reject(new Error("Employee photo failed to load"));
          });
        }
        if (photo.naturalWidth === 0) {
          throw new Error("Employee photo failed to load");
        }
      }
      window.print();
    } catch {
      setPrintError(
        "The employee photo could not be loaded. Choose another photo.",
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const employeeAddress = [
    employee.address,
    employee.village,
    employee.postOffice,
    employee.district,
    employee.state,
    employee.pinCode,
    employee.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      id="employee-id-card-dialog"
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-primary-950/60 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-id-card-title"
    >
      <section className="my-auto w-full max-w-6xl rounded-2xl bg-canvas p-4 shadow-2xl dark:bg-night-panel sm:p-6">
        <div className="id-card-print-hidden mb-5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              <IdCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="employee-id-card-title"
                className="font-heading text-lg font-semibold text-primary-900 dark:text-ink"
              >
                Employee ID card
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                CR80 standard size · 85.6 × 53.98 mm · Front and back
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-primary-500 hover:bg-primary-50 dark:text-ink-muted dark:hover:bg-night-raised"
            onClick={onClose}
            aria-label="Close employee ID card"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="id-card-print-hidden mb-5 flex flex-wrap items-end justify-between gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary-200 bg-white px-4 py-2 text-sm font-medium text-primary-800 hover:bg-primary-50 dark:border-night-line dark:bg-night-raised dark:text-ink-soft">
            <Upload className="h-4 w-4" aria-hidden="true" />
            Choose photo for this print
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              aria-label="Choose employee photo for ID card"
            />
          </label>
          <Button
            type="button"
            onClick={() => void handlePrint()}
            disabled={
              !branding ||
              !barcodeReady ||
              Boolean(barcodeError) ||
              isPrinting
            }
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print front and back
          </Button>
        </div>

        {brandingError && (
          <div role="alert" className="id-card-print-hidden alert-error mb-4">
            {brandingError}
          </div>
        )}
        {photoError && (
          <div role="alert" className="id-card-print-hidden alert-error mb-4">
            {photoError}
          </div>
        )}
        {printError && (
          <div role="alert" className="id-card-print-hidden alert-error mb-4">
            {printError}
          </div>
        )}
        {barcodeError && (
          <div role="alert" className="id-card-print-hidden alert-error mb-4">
            {barcodeError}
          </div>
        )}
        {(!photoUrl || photoUnavailable) && (
          <div
            role="status"
            className="id-card-print-hidden mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            No employee photo is available. A placeholder will be printed.
          </div>
        )}

        {branding ? (
          <>
            <div
              id="employee-id-card-print-area"
              ref={printAreaRef}
              className="flex flex-col items-center gap-5 lg:flex-row lg:items-start lg:justify-center"
            >
              <article
                className="employee-id-card-page relative overflow-hidden rounded-[3mm] border border-primary-200 bg-white text-slate-900 shadow-lg"
                style={cardStyle}
                aria-label="Front of employee ID card"
              >
                <div className="flex h-[12mm] items-center gap-2 bg-primary-900 px-[3mm] text-white">
                  {branding.logoUrl && !logoUnavailable ? (
                    <LazyImage
                      src={branding.logoUrl}
                      alt={`${branding.name} logo`}
                      loading="eager"
                      className="h-[8mm] w-[8mm] rounded bg-white object-contain p-0.5"
                      onError={() => setLogoUnavailable(true)}
                    />
                  ) : (
                    <span className="flex h-[8mm] w-[8mm] items-center justify-center rounded bg-white/15 text-[8px] font-bold">
                      ID
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wide">
                      {branding.name}
                    </p>
                    {branding.tagline && (
                      <p className="truncate text-[7px] text-white/75">
                        {branding.tagline}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-[3mm] px-[3mm] pt-[2mm]">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-bold leading-tight">
                      {employee.name}
                    </p>
                    <p className="mt-[1mm] truncate text-[8px] font-semibold text-primary-700">
                      {designation}
                    </p>
                    <p className="mt-[1mm] truncate text-[7px] text-slate-600">
                      {department}
                    </p>
                    <p className="truncate text-[7px] text-slate-600">
                      {branch}
                    </p>
                    <p className="mt-[2mm] text-[8px] font-bold tracking-wide">
                      ID: {employee.employeeCode}
                    </p>
                  </div>
                  <div className="h-[25mm] w-[19mm] shrink-0 overflow-hidden rounded border border-slate-300 bg-slate-100">
                    {photoUrl && !photoUnavailable ? (
                      <LazyImage
                        data-id-card-photo
                        src={photoUrl}
                        alt={`${employee.name} employee photo`}
                        loading="eager"
                        className="h-full w-full object-cover"
                        onError={() => setPhotoUnavailable(true)}
                      />
                    ) : (
                      <span className="flex h-full flex-col items-center justify-center gap-1 text-slate-500">
                        <UserRound
                          className="h-8 w-8"
                          aria-hidden="true"
                        />
                        <span className="text-[6px]">No photo</span>
                      </span>
                    )}
                  </div>
                </div>
                <p className="absolute bottom-[2mm] left-[3mm] right-[3mm] truncate border-t border-slate-200 pt-[1mm] text-[7px] text-slate-500">
                  {branding.address || "Employee identification"}
                </p>
              </article>

              <article
                className="employee-id-card-page relative overflow-hidden rounded-[3mm] border border-primary-200 bg-white px-[3mm] pt-[2.5mm] text-slate-900 shadow-lg"
                style={cardStyle}
                aria-label="Back of employee ID card"
              >
                <p className="text-[9px] font-bold uppercase tracking-wide text-primary-900">
                  Employee details
                </p>
                <div className="mt-[1.5mm] grid grid-cols-2 gap-x-[3mm] gap-y-[1mm] text-[7px] leading-tight">
                  <p className="truncate">
                    <strong>Mobile:</strong> {employee.mobile || "—"}
                  </p>
                  <p className="truncate">
                    <strong>Email:</strong> {employee.email || "—"}
                  </p>
                  <p className="truncate">
                    <strong>Joined:</strong> {formatDate(employee.joiningDate)}
                  </p>
                  <p className="truncate">
                    <strong>Blood group:</strong> {employee.bloodGroup || "—"}
                  </p>
                </div>
                {employeeAddress && (
                  <p className="mt-[1.5mm] line-clamp-2 text-[7px] leading-tight">
                    <strong>Address:</strong> {employeeAddress}
                  </p>
                )}
                <div className="absolute bottom-[2mm] left-[3mm] right-[3mm] flex items-end justify-between gap-2 border-t border-slate-200 pt-[1.5mm]">
                  <div className="min-w-0 text-[6px] leading-tight text-slate-600">
                    <p className="truncate font-semibold text-primary-900">
                      {branding.name}
                    </p>
                    <p className="truncate">
                      {[branding.phone, branding.email]
                        .filter(Boolean)
                        .join(" · ") || branding.address}
                    </p>
                  </div>
                  <div className="shrink-0 text-center">
                    <svg
                      ref={barcodeRef}
                      className="h-[8mm] max-w-[32mm]"
                      role="img"
                      aria-label={`Barcode for employee ${employee.employeeCode}`}
                    />
                    <p className="text-[6px] font-medium">
                      {employee.employeeCode}
                    </p>
                  </div>
                </div>
              </article>
            </div>
            <p className="id-card-print-hidden mt-4 text-center text-xs text-primary-500 dark:text-ink-muted">
              Print both pages double-sided at 100% / actual size. Select the
              duplex orientation that keeps the back upright.
            </p>
          </>
        ) : (
          <div className="flex min-h-32 items-center justify-center text-sm text-primary-500 dark:text-ink-muted">
            Loading company details...
          </div>
        )}
      </section>
    </div>
  );
};

export default EmployeeIdCard;
