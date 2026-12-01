import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Plus, Trash2, X } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import DatePicker from "../../components/ui/DatePicker";
import { InputField, SelectField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import { holidayService } from "../../services/holidayService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { Holiday } from "../../types";

interface HolidayDraft {
  id: number;
  name: string;
  date: string;
}

const formatHolidayDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const Holidays = () => {
  const { showToast } = useToast();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holidayDrafts, setHolidayDrafts] = useState<HolidayDraft[]>([
    { id: 0, name: "", date: "" },
  ]);
  const nextDraftId = useRef(1);
  const [selectedYear, setSelectedYear] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingHolidayId, setSavingHolidayId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  // Saved holiday dates are shown and locked in the picker so the same day
  // cannot be added twice.
  const holidayDates = useMemo(
    () => holidays.map((holiday) => holiday.date.slice(0, 10)),
    [holidays],
  );

  const loadHolidays = async () => {
    setLoading(true);
    setError("");
    try {
      const items = await holidayService.getAll();
      setHolidays(items.sort((a, b) => a.date.localeCompare(b.date)));
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHolidays();
  }, []);

  const addHoliday = async (
    event: FormEvent<HTMLFormElement>,
    draft: HolidayDraft,
  ) => {
    event.preventDefault();
    if (!draft.date) {
      setError("Pick a date for the holiday.");
      return;
    }
    if (holidayDates.includes(draft.date)) {
      setError("That date is already a company holiday.");
      return;
    }
    setSavingHolidayId(draft.id);
    setError("");
    try {
      const holiday = await holidayService.create({
        name: draft.name.trim(),
        date: draft.date,
      });
      setHolidays((current) =>
        [...current, holiday].sort((a, b) => a.date.localeCompare(b.date)),
      );
      setHolidayDrafts((current) =>
        current.length === 1
          ? [{ ...draft, name: "", date: "" }]
          : current.filter((item) => item.id !== draft.id),
      );
      showToast("Holiday added to the company calendar.", "success");
    } catch (saveError) {
      setError(extractErrorMessage(saveError));
    } finally {
      setSavingHolidayId(null);
    }
  };

  const addHolidayDraft = () => {
    const id = nextDraftId.current++;
    setHolidayDrafts((current) => [...current, { id, name: "", date: "" }]);
  };

  const updateHolidayDraft = (
    id: number,
    field: "name" | "date",
    value: string,
  ) => {
    setHolidayDrafts((current) =>
      current.map((draft) =>
        draft.id === id ? { ...draft, [field]: value } : draft,
      ),
    );
  };

  const removeHolidayDraft = (id: number) => {
    setHolidayDrafts((current) =>
      current.length === 1
        ? [{ ...current[0], name: "", date: "" }]
        : current.filter((draft) => draft.id !== id),
    );
  };

  const removeHoliday = async (holiday: Holiday) => {
    setDeletingId(holiday._id);
    setError("");
    try {
      await holidayService.remove(holiday._id);
      setHolidays((current) =>
        current.filter((item) => item._id !== holiday._id),
      );
      showToast("Holiday removed from the company calendar.", "success");
    } catch (removeError) {
      setError(extractErrorMessage(removeError));
    } finally {
      setDeletingId("");
    }
  };

  const years = [...new Set(holidays.map((holiday) => holiday.date.slice(0, 4)))]
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));
  const visibleHolidays = selectedYear
    ? holidays.filter((holiday) => holiday.date.startsWith(selectedYear))
    : holidays;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <p className="page-kicker">Workspace settings</p>
        <h1 className="page-title">Company holidays</h1>
        <p className="page-subtitle max-w-2xl">
          Maintain the company calendar one holiday at a time. Employees can
          see the configured dates for the year.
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
        <Card className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700 dark:bg-night-raised dark:text-secondary-300">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                  Holiday calendar
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  Add or remove dates for your workspace.
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700 dark:bg-night-raised dark:text-ink-soft">
              {holidays.length} {holidays.length === 1 ? "date" : "dates"}
            </span>
          </div>

          <div className="space-y-3">
            {holidayDrafts.map((draft, index) => (
              <form
                key={draft.id}
                className="rounded-2xl border border-primary-100 bg-primary-50/40 p-4 dark:border-night-line dark:bg-night-raised/50"
                onSubmit={(event) => void addHoliday(event, draft)}
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-primary-800 dark:text-ink-soft">
                    New holiday {holidayDrafts.length > 1 ? index + 1 : ""}
                  </p>
                  {holidayDrafts.length > 1 && (
                    <button
                      type="button"
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary-500 hover:bg-white hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 dark:text-ink-muted dark:hover:bg-night-panel dark:hover:text-rose-300"
                      onClick={() => removeHolidayDraft(draft.id)}
                      disabled={savingHolidayId !== null}
                      aria-label={`Remove holiday draft ${index + 1}`}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_0.72fr_auto] sm:items-end">
                  <InputField
                    id={`holiday-name-${draft.id}`}
                    label="Holiday name"
                    value={draft.name}
                    onChange={(event) =>
                      updateHolidayDraft(draft.id, "name", event.target.value)
                    }
                    maxLength={120}
                    required
                  />
                  <DatePicker
                    id={`holiday-date-${draft.id}`}
                    label="Date"
                    value={draft.date}
                    onChange={(nextDate) =>
                      updateHolidayDraft(draft.id, "date", nextDate)
                    }
                    holidays={holidays}
                    disabledDates={holidayDates}
                    required
                  />
                  <Button
                    type="submit"
                    size="sm"
                    isLoading={savingHolidayId === draft.id}
                    disabled={savingHolidayId !== null}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              </form>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addHolidayDraft}
              disabled={savingHolidayId !== null}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add another holiday
            </Button>
          </div>

          <div className="flex flex-col gap-3 border-t border-primary-100 pt-4 dark:border-night-line sm:flex-row sm:items-end sm:justify-between">
            <p className="text-sm font-semibold text-primary-900 dark:text-ink">
              Saved holidays
            </p>
            <SelectField
              label="Filter by year"
              value={selectedYear}
              onChange={(event) => setSelectedYear(event.target.value)}
              wrapperClassName="sm:w-48"
            >
              <option value="">All years</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </SelectField>
          </div>

          {visibleHolidays.length ? (
            <ul className="divide-y divide-primary-100 dark:divide-night-line">
              {visibleHolidays.map((holiday) => (
                <li
                  key={holiday._id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-primary-900 dark:text-ink">
                      {holiday.name}
                    </span>
                    <span className="text-xs text-primary-500 dark:text-ink-muted">
                      {formatHolidayDate(holiday.date)}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    isLoading={deletingId === holiday._id}
                    disabled={Boolean(deletingId && deletingId !== holiday._id)}
                    onClick={() => void removeHoliday(holiday)}
                    aria-label={`Remove ${holiday.name}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-primary-50 p-4 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
              {holidays.length
                ? `No holidays found for ${selectedYear}.`
                : "No holidays are configured yet."}
            </p>
          )}
        </Card>
      )}
    </div>
  );
};

export default Holidays;
