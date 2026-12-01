interface BrandMarkProps {
  className?: string;
  compact?: boolean;
  tone?: "dark" | "light";
}

const BrandMark = ({
  className = "",
  compact = false,
  tone = "dark",
}: BrandMarkProps) => {
  const titleClass =
    tone === "light" ? "text-primary-900 dark:text-ink" : "text-white";
  const subtitleClass =
    tone === "light"
      ? "text-secondary-700 dark:text-secondary-300"
      : "text-secondary-300";

  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <img
        src="/logo/hansariabook.png"
        alt=""
        className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-primary-950/10 dark:ring-white/10"
      />
      {!compact && (
        <span className="leading-tight">
          <span
            className={`block font-heading text-lg font-semibold tracking-wide ${titleClass}`}
          >
            Hansaria Book
          </span>
          <span
            className={`block text-[10px] font-medium uppercase tracking-[0.22em] ${subtitleClass}`}
          >
            Attendance Management
          </span>
        </span>
      )}
    </span>
  );
};

export default BrandMark;
