import { useToast } from "../context/ToastContext";
import { CheckCircle2, XCircle, Info, X } from "lucide-react";

const variantStyles = {
  success:
    "border-l-secondary bg-white text-primary-900 dark:bg-night-raised dark:text-ink",
  error:
    "border-l-rose-600 bg-white text-primary-900 dark:bg-night-raised dark:text-ink",
  info: "border-l-primary-700 bg-white text-primary-900 dark:border-l-primary-400 dark:bg-night-raised dark:text-ink",
};

const variantIcon = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

const variantIconColor = {
  success: "text-secondary-700 dark:text-secondary-300",
  error: "text-rose-600 dark:text-rose-400",
  info: "text-primary-700 dark:text-primary-300",
};

const Toast = () => {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed left-4 right-4 top-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96"
      role="region"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon = variantIcon[toast.variant];
        return (
          <div
            key={toast.id}
            className={`${variantStyles[toast.variant]} pointer-events-auto flex animate-slide-in-right items-start gap-3 rounded-2xl border-l-4 p-4 shadow-soft`}
          >
            <Icon
              className={`mt-0.5 h-5 w-5 flex-shrink-0 ${variantIconColor[toast.variant]}`}
              aria-hidden="true"
            />
            <p className="flex-1 font-body text-sm">{toast.message}</p>
            <button
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="-m-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-primary-400 transition-colors duration-200 hover:bg-primary-50 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 active:scale-95 dark:text-ink-faint dark:hover:bg-white/10 dark:hover:text-ink-soft"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default Toast;
