import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ExternalLink, Link2, Video } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { InputField, TextareaField } from "../../components/ui/Field";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../context/ToastContext";
import {
  calendarService,
  type CalendarConnectionStatus,
  type CompanyMeeting,
  type MeetingEmployee,
} from "../../services/calendarService";
import { extractErrorMessage } from "../../utils/errorHandler";

const TIME_ZONE = "Asia/Kolkata";

const indiaInputValue = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
};

const indiaInputToIso = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("Enter a valid meeting date and time");
  }
  const date = new Date(`${value}:00+05:30`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Enter a valid meeting date and time");
  }
  return date.toISOString();
};

const formatMeetingTime = (value: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));

const Meetings = () => {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<CalendarConnectionStatus | null>(null);
  const [employees, setEmployees] = useState<MeetingEmployee[]>([]);
  const [meetings, setMeetings] = useState<CompanyMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [startAt, setStartAt] = useState(() =>
    indiaInputValue(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [endAt, setEndAt] = useState(() =>
    indiaInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000)),
  );
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [externalEmailsText, setExternalEmailsText] = useState("");

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [connection, employeeList, meetingList] = await Promise.all([
        calendarService.getStatus(),
        calendarService.getEmployees(),
        calendarService.getMeetings(),
      ]);
      setStatus(connection);
      setEmployees(employeeList);
      setMeetings(meetingList);
    } catch (loadError) {
      setError(extractErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  useEffect(() => {
    const result = searchParams.get("calendar");
    if (!result) return;
    if (result === "connected") {
      showToast("Company Google Calendar connected.", "success");
      void loadPage();
    } else if (result === "cancelled") {
      showToast("Google Calendar connection was cancelled.", "info");
    } else {
      showToast("Google Calendar could not be connected. Check the setup and try again.", "error");
    }
    setSearchParams({}, { replace: true });
  }, [loadPage, searchParams, setSearchParams, showToast]);

  const connectCalendar = async () => {
    setConnecting(true);
    setError("");
    try {
      const authorizationUrl = await calendarService.connect();
      window.location.assign(authorizationUrl);
    } catch (connectError) {
      setError(extractErrorMessage(connectError));
      setConnecting(false);
    }
  };

  const toggleEmployee = (employeeId: string) => {
    setSelectedEmployeeIds((current) =>
      current.includes(employeeId)
        ? current.filter((id) => id !== employeeId)
        : [...current, employeeId],
    );
  };

  const createMeeting = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const externalEmails = externalEmailsText
        .split(/[,\n;]/)
        .map((email) => email.trim())
        .filter(Boolean);
      await calendarService.createMeeting({
        title,
        notes,
        startAt: indiaInputToIso(startAt),
        endAt: indiaInputToIso(endAt),
        timeZone: TIME_ZONE,
        employeeIds: selectedEmployeeIds,
        externalEmails,
      });
      setTitle("");
      setNotes("");
      setSelectedEmployeeIds([]);
      setExternalEmailsText("");
      setMeetings(await calendarService.getMeetings());
      showToast("Meeting booked and invitations sent.", "success");
    } catch (createError) {
      setError(extractErrorMessage(createError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-primary-100 bg-gradient-to-br from-white to-secondary-50/60 p-5 dark:border-night-line dark:from-night-panel dark:to-night-raised sm:p-7">
        <p className="page-kicker">Workspace</p>
        <h1 className="page-title">Meetings</h1>
        <p className="page-subtitle max-w-2xl">
          Book company meetings with Google Meet, invite employees or external
          guests, and share notes through Google Calendar.
        </p>
      </header>

      {error && <div role="alert" className="alert-error">{error}</div>}

      {loading ? (
        <div className="flex min-h-56 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : (
        <>
          <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-night-raised dark:text-ink-soft">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-semibold text-primary-900 dark:text-ink">
                  Company Google Calendar
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  {status?.connected
                    ? `Connected as ${status.accountEmail}`
                    : status?.configured
                      ? "Connect the Google account that should own company meetings."
                      : "Google Calendar is not configured by the platform administrator."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant={status?.connected ? "outline" : "primary"}
              isLoading={connecting}
              disabled={!status?.configured}
              onClick={() => void connectCalendar()}
            >
              {status?.connected ? "Change Google account" : "Connect Google Calendar"}
            </Button>
          </Card>

          {status?.connected && status.configured && (
            <Card>
              <div className="mb-5">
                <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                  Book a meeting
                </h2>
                <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                  Google Calendar will create the Meet link and email invitations
                  to all selected attendees. Times use India Standard Time.
                </p>
              </div>
              <form className="space-y-5" onSubmit={(event) => void createMeeting(event)}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    id="meeting-title"
                    label="Meeting title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={120}
                    required
                  />
                  <InputField
                    id="meeting-start"
                    label="Start time (IST)"
                    type="datetime-local"
                    value={startAt}
                    onChange={(event) => setStartAt(event.target.value)}
                    required
                  />
                  <InputField
                    id="meeting-end"
                    label="End time (IST)"
                    type="datetime-local"
                    value={endAt}
                    onChange={(event) => setEndAt(event.target.value)}
                    required
                  />
                  <TextareaField
                    id="meeting-external-emails"
                    label="External invitee emails"
                    hint="Separate addresses with commas, semicolons, or new lines."
                    value={externalEmailsText}
                    onChange={(event) => setExternalEmailsText(event.target.value)}
                    className="min-h-24"
                  />
                </div>
                <TextareaField
                  id="meeting-notes"
                  label="Meeting notes"
                  hint="These notes will be included in the Google Calendar invitation."
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={8000}
                  className="min-h-28"
                />

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-primary-800 dark:text-ink-soft">
                    Invite active employees ({selectedEmployeeIds.length} selected)
                  </legend>
                  <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-primary-100 p-2 dark:border-night-line">
                    {employees.length ? (
                      employees.map((employee) => (
                        <label
                          key={employee._id}
                          className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-primary-50 dark:hover:bg-night-raised"
                        >
                          <input
                            type="checkbox"
                            checked={selectedEmployeeIds.includes(employee._id)}
                            onChange={() => toggleEmployee(employee._id)}
                            className="h-4 w-4 rounded border-primary-300 text-primary-700 focus:ring-secondary-400 dark:border-night-line dark:bg-night-raised"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium text-primary-800 dark:text-ink-soft">
                              {employee.name} · {employee.employeeCode}
                            </span>
                            <span className="block truncate text-xs text-primary-500 dark:text-ink-muted">
                              {employee.email}
                            </span>
                          </span>
                        </label>
                      ))
                    ) : (
                      <p className="p-3 text-sm text-primary-500 dark:text-ink-muted">
                        There are no active employees to invite.
                      </p>
                    )}
                  </div>
                </fieldset>

                <div className="flex justify-end">
                  <Button type="submit" isLoading={saving}>
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Book and send invitations
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <section className="space-y-4">
            <div>
              <h2 className="font-heading text-xl font-semibold text-primary-900 dark:text-ink">
                Booked meetings
              </h2>
              <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                Upcoming meetings and the last 30 days.
              </p>
            </div>
            {meetings.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {meetings.map((meeting) => (
                  <Card key={meeting._id} className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-primary-900 dark:text-ink">
                          {meeting.title}
                        </h3>
                        <p className="mt-1 text-sm text-primary-500 dark:text-ink-muted">
                          {formatMeetingTime(meeting.startAt, meeting.timeZone)} –{" "}
                          {formatMeetingTime(meeting.endAt, meeting.timeZone)}
                        </p>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary-50 text-secondary-800 dark:bg-night-raised dark:text-secondary-300">
                        <Video className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    {meeting.notes && (
                      <p className="whitespace-pre-wrap text-sm text-primary-600 dark:text-ink-muted">
                        {meeting.notes}
                      </p>
                    )}
                    <p className="text-xs text-primary-500 dark:text-ink-muted">
                      {meeting.attendees.length} invitee
                      {meeting.attendees.length === 1 ? "" : "s"}
                      {meeting.attendees.length > 0 &&
                        ` · ${meeting.attendees.map((attendee) => attendee.name || attendee.email).join(", ")}`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={meeting.meetLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary-900 px-4 py-2 text-sm font-medium text-white hover:bg-primary-800 dark:bg-primary-500"
                      >
                        <Video className="h-4 w-4" aria-hidden="true" />
                        Join Google Meet
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={meeting.googleEventLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary-200 px-4 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 dark:border-night-line dark:text-ink-soft dark:hover:bg-night-raised"
                      >
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                        Open calendar event
                      </a>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="text-sm text-primary-500 dark:text-ink-muted">
                No meetings have been booked in this workspace yet.
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default Meetings;
