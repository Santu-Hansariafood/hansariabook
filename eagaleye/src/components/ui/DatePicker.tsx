import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";

export interface DatePickerHoliday {
  /** ISO date in `YYYY-MM-DD` form. */
  date: string;
  /** Optional display name shown on the marked day. */
  name?: string;
}

type FieldTone = "default" | "error";

interface DatePickerProps {
  id?: string;
  label?: ReactNode;
  hint?: ReactNode;
  tone?: FieldTone;
  /** Controlled value as `YYYY-MM-DD` (empty string when unset). */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Earliest selectable date (`YYYY-MM-DD`). */
  min?: string;
  /** Latest selectable date (`YYYY-MM-DD`). */
  max?: string;
  disabled?: boolean;
  required?: boolean;
  /** Days to mark as holidays on the calendar. */
  holidays?: DatePickerHoliday[];
  /** Dates that cannot be selected (ISO `YYYY-MM-DD`), e.g. holidays already saved. */
  disabledDates?: string[];
  className?: string;
  wrapperClassName?: string;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const POPOVER_MIN_WIDTH = 288;

const pad2 = (value: number) => String(value).padStart(2, "0");

const toISO = (year: number, month: number, day: number) =>
  `${year}-${pad2(month + 1)}-${pad2(day)}`;

const parseISO = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
};

const formatLongDate = (value: string) => {
  const parsed = parseISO(value);
  if (!parsed) return value;
  return new Date(parsed.year, parsed.month, parsed.day).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short", year: "numeric" },
  );
};

const formatDayMonth = (value: string) => {
  const parsed = parseISO(value);
  if (!parsed) return value;
  return new Date(parsed.year, parsed.month, parsed.day).toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short" },
  );
};

const isSunday = (value: string) => {
  const parsed = parseISO(value);
  if (!parsed) return false;
  return new Date(parsed.year, parsed.month, parsed.day).getDay() === 0;
};

const DatePicker = ({
  id,
  label,
  hint,
  tone = "default",
  value,
  onChange,
  placeholder = "Select date",
  min,
  max,
  disabled = false,
  required = false,
  holidays,
  disabledDates,
  className = "",
  wrapperClassName = "",
}: DatePickerProps) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    width: POPOVER_MIN_WIDTH,
  });

  const initial = parseISO(value);
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(
    () => initial?.year ?? now.getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState(
    () => initial?.month ?? now.getMonth(),
  );

  const today = toISO(now.getFullYear(), now.getMonth(), now.getDate());

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    (holidays ?? []).forEach((holiday) => {
      if (holiday.date) map.set(holiday.date.slice(0, 10), holiday.name ?? "");
    });
    return map;
  }, [holidays]);

  const disabledDateSet = useMemo(
    () => new Set((disabledDates ?? []).map((date) => date.slice(0, 10))),
    [disabledDates],
  );

  const monthHolidays = useMemo(() => {
    const prefix = `${viewYear}-${pad2(viewMonth + 1)}-`;
    return (holidays ?? [])
      .filter((holiday) => holiday.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, viewYear, viewMonth]);

  const reposition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const width = Math.min(
      Math.max(rect.width, POPOVER_MIN_WIDTH),
      viewportWidth - 16,
    );
    let left = rect.left;
    if (left + width > viewportWidth - 8) left = viewportWidth - width - 8;
    if (left < 8) left = 8;
    let top = rect.bottom + 8;
    const popover = popoverRef.current;
    if (popover) {
      const height = popover.offsetHeight;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      if (spaceBelow < height + 16 && spaceAbove > spaceBelow) {
        top = Math.max(8, rect.top - height - 8);
      }
    }
    setCoords({ top, left, width });
  }, []);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const base = parseISO(value);
    setViewYear(base?.year ?? now.getFullYear());
    setViewMonth(base?.month ?? now.getMonth());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, reposition]);

  useLayoutEffect(() => {
    if (open) reposition();
  }, [open, viewYear, viewMonth, reposition]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const isDisabledDay = (iso: string) =>
    disabledDateSet.has(iso) ||
    Boolean((min && iso < min) || (max && iso > max));

  const selectDay = (day: number) => {
    const iso = toISO(viewYear, viewMonth, day);
    if (isDisabledDay(iso)) return;
    onChange(iso);
    setOpen(false);
  };

  const leadingBlanks = new Date(viewYear, viewMonth, 1).getDay();
  const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: totalDays }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div ref={containerRef} className={clsx("relative", wrapperClassName)}>
      {label ? (
        <span className="block text-sm font-medium text-primary-800 dark:text-ink-soft">
          {label}
        </span>
      ) : null}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-required={required || undefined}
        onClick={toggle}
        className={clsx(
          "field flex items-center justify-between gap-2 text-left",
          !value && "text-primary-500 dark:text-ink-faint",
          tone === "error" &&
            "border-rose-300 focus:border-rose-400 focus:ring-rose-100 dark:border-rose-500/50 dark:focus:border-rose-400 dark:focus:ring-rose-500/20",
          className,
        )}
      >
        <span className={clsx("truncate", !value && "font-normal")}>
          {value ? formatLongDate(value) : placeholder}
        </span>
        <CalendarDays
          className="h-4 w-4 shrink-0 text-primary-400 dark:text-ink-faint"
          aria-hidden="true"
        />
      </button>
      {hint ? (
        <span className="mt-1.5 block text-xs font-normal leading-5 text-primary-400 dark:text-ink-faint">
          {hint}
        </span>
      ) : null}

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Choose a date"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
            }}
            className="z-50 max-h-[min(70dvh,26rem)] overflow-y-auto rounded-2xl border border-primary-100 bg-white p-3 shadow-lift dark:border-night-line dark:bg-night-panel"
          >
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-primary-600 transition hover:bg-primary-50 dark:text-ink-muted dark:hover:bg-night-raised"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold text-primary-900 dark:text-ink">
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-primary-600 transition hover:bg-primary-50 dark:text-ink-muted dark:hover:bg-night-raised"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-7 justify-items-center gap-0.5">
              {WEEKDAYS.map((weekday) => (
                <span
                  key={weekday}
                  className="py-1 text-[11px] font-semibold uppercase tracking-wide text-primary-400 dark:text-ink-faint"
                >
                  {weekday}
                </span>
              ))}
              {cells.map((day, index) => {
                if (day === null)
                  return (
                    <span
                      key={`blank-${index}`}
                      className="h-9 w-9"
                      aria-hidden="true"
                    />
                  );
                const iso = toISO(viewYear, viewMonth, day);
                const holidayName = holidayMap.get(iso);
                const isHoliday = holidayName !== undefined;
                const isSundayDate = isSunday(iso);
                const isSelected = value === iso;
                const isToday = iso === today;
                const isDisabled = isDisabledDay(iso);
                const isBlockedHoliday = isHoliday && isDisabled;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => selectDay(day)}
                    title={
                      isHoliday
                        ? `${holidayName || "Holiday"}${isBlockedHoliday ? " · already added" : ""}`
                        : isSundayDate
                          ? "Sunday"
                          : undefined
                    }
                    aria-label={`${day} ${MONTHS[viewMonth]} ${viewYear}${
                      isHoliday
                        ? `, holiday${holidayName ? `: ${holidayName}` : ""}${
                            isBlockedHoliday ? ", already added" : ""
                          }`
                        : isSundayDate
                          ? ", Sunday"
                          : ""
                    }`}
                    aria-current={isSelected ? "date" : undefined}
                    className={clsx(
                      "relative flex h-9 w-9 items-center justify-center rounded-lg text-sm transition",
                      isDisabled &&
                        !isHoliday &&
                        "cursor-not-allowed text-primary-300 dark:text-ink-faint",
                      isBlockedHoliday &&
                        "cursor-not-allowed bg-secondary-100/70 font-semibold text-secondary-600 line-through decoration-secondary-400/70 dark:bg-secondary-500/10 dark:text-secondary-300/70",
                      !isDisabled &&
                        !isSelected &&
                        !isHoliday &&
                        "text-primary-800 hover:bg-primary-50 dark:text-ink-soft dark:hover:bg-night-raised",
                      isHoliday &&
                        !isSelected &&
                        !isDisabled &&
                        "bg-secondary-50 font-semibold text-secondary-800 hover:bg-secondary-100 dark:bg-secondary-500/15 dark:text-secondary-200 dark:hover:bg-secondary-500/25",
                      isSelected &&
                        "bg-primary-900 font-semibold text-secondary-100 dark:bg-primary-500 dark:text-night",
                      !isSelected &&
                        isToday &&
                        !isDisabled &&
                        "ring-1 ring-inset ring-secondary-400",
                      isSundayDate &&
                        !isSelected &&
                        !isHoliday &&
                        "bg-rose-50 font-semibold text-rose-700 dark:bg-rose-950/30 dark:text-rose-300",
                    )}
                  >
                    {day}
                    {isHoliday ? (
                      <span
                        className={clsx(
                          "absolute bottom-1 h-1 w-1 rounded-full",
                          isSelected
                            ? "bg-secondary-100 dark:bg-night"
                            : "bg-secondary-500 dark:bg-secondary-300",
                        )}
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {monthHolidays.length > 0 ? (
              <div className="mt-3 border-t border-primary-100 pt-3 dark:border-night-line">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary-400 dark:text-ink-faint">
                  Holidays this month
                </p>
                <ul className="mt-2 space-y-1.5">
                  {monthHolidays.map((holiday) => (
                    <li
                      key={holiday.date}
                      className="flex items-center gap-2 text-xs text-primary-700 dark:text-ink-soft"
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-secondary-500 dark:bg-secondary-300"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {holiday.name || "Holiday"}
                      </span>
                      <span className="ml-auto shrink-0 tabular-nums text-primary-400 dark:text-ink-faint">
                        {formatDayMonth(holiday.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>,
          document.body,
        )}
    </div>
  );
};

export default DatePicker;
export type { DatePickerProps };
