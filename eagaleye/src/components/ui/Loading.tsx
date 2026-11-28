import clsx from "clsx";

type LoadingSize = "sm" | "md" | "lg";

interface LoadingProps {
  label?: string | null;
  size?: LoadingSize;
  fullscreen?: boolean;
  className?: string;
}

const boxClasses: Record<LoadingSize, string> = {
  sm: "h-12 w-12",
  md: "h-20 w-20",
  lg: "h-28 w-28",
};

const logoClasses: Record<LoadingSize, string> = {
  sm: "h-8 w-8",
  md: "h-12 w-12",
  lg: "h-16 w-16",
};

const labelClasses: Record<LoadingSize, string> = {
  sm: "text-[11px]",
  md: "text-xs",
  lg: "text-sm",
};

const Loading = ({
  label = "Loading…",
  size = "md",
  fullscreen = false,
  className = "",
}: LoadingProps) => (
  <div
    role="status"
    aria-live="polite"
    className={clsx(
      "flex animate-fade-in flex-col items-center justify-center gap-5",
      fullscreen ? "min-h-[100dvh] px-6" : "py-12",
      className,
    )}
  >
    <span
      className={clsx(
        "relative flex items-center justify-center",
        boxClasses[size],
      )}
    >
      <span
        aria-hidden="true"
        className="absolute -inset-3 rounded-full bg-secondary-400/25 blur-2xl dark:bg-secondary-400/15"
      />
      <span
        aria-hidden="true"
        className="loading-orbit absolute inset-0 animate-spin rounded-full border-2 border-primary-200/70 border-t-secondary-500 dark:border-night-line dark:border-t-secondary-400"
      />
      <img
        src="/logo/hansariabook.png"
        alt=""
        className={clsx(
          "loading-logo relative animate-pulse rounded-2xl bg-white object-contain p-1 shadow-lift ring-1 ring-primary-900/5 dark:bg-night-raised dark:ring-white/10",
          logoClasses[size],
        )}
      />
    </span>
    {label ? (
      <span
        className={clsx(
          "font-body font-medium uppercase tracking-[0.2em] text-primary-500 dark:text-ink-muted",
          labelClasses[size],
        )}
      >
        {label}
      </span>
    ) : null}
  </div>
);

export default Loading;
export type { LoadingProps, LoadingSize };
