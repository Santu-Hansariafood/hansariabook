import { useEffect, useState, type FormEvent } from "react";
import { Clock3, Plus, Trash2 } from "lucide-react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import {
  overtimeTimesheetService,
  type OvertimeTimesheetEntryInput,
} from "../../services/overtimeTimesheetService";
import { extractErrorMessage } from "../../utils/errorHandler";
import type { OvertimeTimesheet } from "../../types";

interface EntryDraft extends OvertimeTimesheetEntryInput {
  id: string;
}

const createEmptyEntry = (): EntryDraft => ({
  id: `${Date.now()}-${Math.random()}`,
  startTime: "",
  endTime: "",
  description: "",
});

const formatDuration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
};

const todayLabel = () =>
  new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const OvertimeTimesheetPage = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [timesheets, setTimesheets] = useState<OvertimeTimesheet[]>([]);
  const [entries, setEntries] = useState<EntryDraft[]>([createEmptyEntry()]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const loadToday = async () => {
      if (user?.role !== "employee" || !user.employeeId) {
        setIsLoading(false);
        return;
      }
      try {
        const result = await overtimeTimesheetService.getMine();
        if (isCurrent) setTimesheets(result);
      } catch (loadError) {
        if (isCurrent) setError(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadToday();
    return () => {
      isCurrent = false;
    };
  }, [user?.employeeId, user?.role]);

  const updateEntry = (
    id: string,
    field: keyof OvertimeTimesheetEntryInput,
    value: string,
  ) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, [field]: value } : entry,
      ),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (user?.role !== "employee" || !user.employeeId) {
      setError("Your login is not linked to an employee profile.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      const saved = await overtimeTimesheetService.submit(
        entries.map(({ startTime, endTime, description }) => ({
          startTime,
          endTime,
          description,
        })),
      );
      setTimesheets((current) => [saved, ...current]);
      setEntries([createEmptyEntry()]);
      showToast("Overtime timesheet submitted for admin/HR review.", "success");
    } catch (submitError) {
      setError(extractErrorMessage(submitError));
    } finally {
      setIsSaving(false);
    }
  };

  if (user?.role !== "employee") {
    return (
      <div className="alert-error" role="alert">
        Overtime timesheets are available to employee accounts.
      </div>
    );
  }

  if (!user.employeeId) {
    return (
      <div className="alert-error" role="alert">
        Your login is not linked to an employee profile. Contact HR.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="page-kicker">Extra hours</p>
        <h1 className="page-title">Overtime timesheet</h1>
        <p className="page-subtitle">
          Record extra work completed today. Submissions need admin/HR approval.
        </p>
      </header>

      <Card className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl bg-primary-50 p-4 text-sm text-primary-800 dark:bg-night-raised dark:text-ink-soft">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Work date: {todayLabel()}</p>
            <p className="mt-1 text-primary-600 dark:text-ink-muted">
              The date is set by the server. Past dates and overnight entries
              cannot be submitted.
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="alert-error">
            {error}
          </div>
        )}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="space-y-4">
            {entries.map((entry, index) => (
              <fieldset
                key={entry.id}
                className="grid gap-3 rounded-xl border border-primary-100 p-4 sm:grid-cols-2 dark:border-night-line"
              >
                <legend className="px-1 text-sm font-semibold text-primary-800 dark:text-ink-soft">
                  Overtime entry {index + 1}
                </legend>
                <InputField
                  label="Start time"
                  type="time"
                  value={entry.startTime}
                  onChange={(event) =>
                    updateEntry(entry.id, "startTime", event.target.value)
                  }
                  required
                />
                <InputField
                  label="End time"
                  type="time"
                  value={entry.endTime}
                  onChange={(event) =>
                    updateEntry(entry.id, "endTime", event.target.value)
                  }
                  required
                />
                <InputField
                  label="Work description"
                  value={entry.description}
                  onChange={(event) =>
                    updateEntry(entry.id, "description", event.target.value)
                  }
                  placeholder="What extra work did you complete?"
                  minLength={3}
                  maxLength={300}
                  required
                  wrapperClassName="sm:col-span-2"
                />
                <div className="sm:col-span-2 sm:text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setEntries((current) =>
                        current.length > 1
                          ? current.filter((item) => item.id !== entry.id)
                          : current,
                      )
                    }
                    disabled={entries.length === 1 || isSaving}
                    aria-label={`Remove overtime entry ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                    entry
                  </Button>
                </div>
              </fieldset>
            ))}
          </div>

          <div className="flex flex-col gap-3 border-t border-primary-100 pt-4 sm:flex-row sm:justify-between dark:border-night-line">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setEntries((current) => [...current, createEmptyEntry()])
              }
              disabled={entries.length >= 20 || isSaving}
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add another entry
            </Button>
            <Button type="submit" isLoading={isSaving} disabled={isLoading}>
              Save timesheet
            </Button>
          </div>
        </form>
      </Card>

      <section className="space-y-3" aria-labelledby="submitted-overtime-title">
        <div>
          <h2
            id="submitted-overtime-title"
            className="font-heading text-xl font-semibold text-primary-900 dark:text-ink"
          >
            Recent submissions
          </h2>
          <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
            Your recent timesheets remain visible while they are reviewed.
            Approved hours are added to payroll through the monthly Excel
            register.
          </p>
        </div>
        {isLoading ? (
          <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-primary-500 dark:text-ink-muted">
            <Spinner /> Loading recent timesheets...
          </div>
        ) : timesheets.length === 0 ? (
          <Card className="text-sm text-primary-500 dark:text-ink-muted">
            No overtime timesheets submitted in the last 30 days.
          </Card>
        ) : (
          timesheets.map((timesheet) => (
            <Card key={timesheet._id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${timesheet.status === "APPROVED" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : timesheet.status === "REJECTED" ? "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200" : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"}`}
                >
                  {timesheet.status}
                </span>
                <span className="text-sm font-semibold tabular-nums text-primary-800 dark:text-ink-soft">
                  Total: {formatDuration(timesheet.totalMinutes)}
                </span>
              </div>
              <ul className="divide-y divide-primary-100 dark:divide-night-line">
                {timesheet.entries.map((entry) => (
                  <li
                    key={entry._id}
                    className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="font-medium tabular-nums text-primary-800 dark:text-ink-soft">
                      {entry.startTime}–{entry.endTime} ·{" "}
                      {formatDuration(entry.minutes)}
                    </span>
                    <span className="text-primary-500 dark:text-ink-muted">
                      {entry.description}
                    </span>
                  </li>
                ))}
              </ul>
              {timesheet.reviewNote && (
                <p className="rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-600 dark:bg-night-raised dark:text-ink-muted">
                  Review note: {timesheet.reviewNote}
                </p>
              )}
            </Card>
          ))
        )}
      </section>
    </div>
  );
};

export default OvertimeTimesheetPage;
