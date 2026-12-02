import { forwardRef, type ButtonHTMLAttributes } from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary-950 text-white shadow-lift hover:bg-primary-800 hover:shadow-soft disabled:bg-primary-100 disabled:text-primary-400 disabled:shadow-none dark:bg-secondary-500 dark:text-white dark:hover:bg-secondary-400 dark:disabled:bg-night-panel dark:disabled:text-ink-faint",
  secondary:
    "bg-secondary-600 text-white shadow-lift hover:bg-secondary-700 hover:shadow-soft disabled:bg-primary-100 disabled:text-primary-400 disabled:shadow-none dark:bg-secondary-500 dark:text-white dark:hover:bg-secondary-400 dark:disabled:bg-night-panel dark:disabled:text-ink-faint",
  outline:
    "border border-primary-200 bg-white/80 text-primary-800 hover:border-secondary-400 hover:bg-secondary-50 disabled:border-primary-100 disabled:bg-white/50 disabled:text-primary-300 dark:border-night-line dark:bg-night-panel/80 dark:text-ink-soft dark:hover:border-secondary-400 dark:hover:bg-night-raised dark:disabled:border-night-line dark:disabled:bg-night-panel/50 dark:disabled:text-ink-faint",
  ghost:
    "text-primary-600 hover:bg-primary-950/[0.06] hover:text-primary-900 disabled:text-primary-300 dark:text-ink-muted dark:hover:bg-white/10 dark:hover:text-ink dark:disabled:text-ink-faint",
  danger:
    "bg-rose-700 text-white shadow-lift hover:bg-rose-800 disabled:bg-primary-100 disabled:text-primary-400 disabled:shadow-none dark:bg-rose-600 dark:hover:bg-rose-500 dark:disabled:bg-night-panel dark:disabled:text-ink-faint",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 rounded-xl px-3 py-1.5 text-xs",
  md: "min-h-11 rounded-xl px-5 py-3 text-sm",
  lg: "min-h-12 rounded-2xl px-6 py-3.5 text-sm",
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      isLoading = false,
      fullWidth = false,
      disabled,
      className = "",
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={clsx(
          "inline-flex items-center justify-center gap-2 font-medium transition duration-200 ease-out max-sm:min-h-11 max-sm:active:translate-y-px motion-reduce:transition-none",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas dark:focus-visible:ring-offset-night",
          "active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:active:scale-100",
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && "w-full",
          className,
        )}
        {...props}
      >
        {isLoading && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export default Button;
export type { ButtonProps, ButtonSize, ButtonVariant };
