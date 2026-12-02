import mongoose from "mongoose";

export interface ValidatedMeetingInput {
  title: string;
  agenda: string;
  notes: string;
  meetingLink: string;
  startAt: Date;
  endAt: Date;
  timeZone: string;
  employeeIds: string[];
  externalEmails: string[];
}

const invalidMeeting = (message: string): never => {
  throw { statusCode: 400, message };
};

export const validateMeetingInput = (
  value: unknown,
  now = Date.now(),
): ValidatedMeetingInput => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return invalidMeeting("Meeting details are required");
  }
  const body = value as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const agenda = typeof body.agenda === "string" ? body.agenda.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const meetingLink =
    typeof body.meetingLink === "string" ? body.meetingLink.trim() : "";
  if (
    typeof body.timeZone !== "undefined" &&
    typeof body.timeZone !== "string"
  ) {
    return invalidMeeting("A valid time zone is required");
  }
  const timeZone =
    typeof body.timeZone === "string" ? body.timeZone.trim() : "Asia/Kolkata";
  if (!title || title.length > 120) {
    return invalidMeeting("Meeting title is required and must be 120 characters or fewer");
  }
  if (typeof body.agenda !== "undefined" && typeof body.agenda !== "string") {
    return invalidMeeting("Meeting agenda must be text");
  }
  if (agenda.length > 120) {
    return invalidMeeting("Meeting agenda must be 120 characters or fewer");
  }
  if (typeof body.notes !== "undefined" && typeof body.notes !== "string") {
    return invalidMeeting("Meeting notes must be text");
  }
  if (notes.length > 8000) {
    return invalidMeeting("Meeting notes must be 8,000 characters or fewer");
  }
  if (
    typeof body.meetingLink !== "undefined" &&
    typeof body.meetingLink !== "string"
  ) {
    return invalidMeeting("Meeting link must be a URL");
  }
  if (meetingLink.length > 2048) {
    return invalidMeeting("Meeting link must be 2,048 characters or fewer");
  }
  if (meetingLink) {
    try {
      const parsedLink = new URL(meetingLink);
      if (
        parsedLink.protocol !== "https:" ||
        !parsedLink.hostname ||
        parsedLink.username ||
        parsedLink.password
      ) {
        return invalidMeeting("Meeting link must be a valid HTTPS URL");
      }
    } catch {
      return invalidMeeting("Meeting link must be a valid HTTPS URL");
    }
  }

  const dateTimeWithOffset =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
  const startAt =
    typeof body.startAt === "string" && dateTimeWithOffset.test(body.startAt)
      ? new Date(body.startAt)
      : new Date(NaN);
  const endAt =
    typeof body.endAt === "string" && dateTimeWithOffset.test(body.endAt)
      ? new Date(body.endAt)
      : new Date(NaN);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return invalidMeeting("Valid meeting start and end times are required");
  }
  if (startAt.getTime() < now) {
    return invalidMeeting("Meeting start time cannot be in the past");
  }
  const duration = endAt.getTime() - startAt.getTime();
  if (duration < 60 * 1000 || duration > 12 * 60 * 60 * 1000) {
    return invalidMeeting("Meeting duration must be between 1 minute and 12 hours");
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(startAt);
  } catch {
    return invalidMeeting("A valid time zone is required");
  }

  if (
    typeof body.employeeIds !== "undefined" &&
    !Array.isArray(body.employeeIds)
  ) {
    return invalidMeeting("Employee invitees must be a list of IDs");
  }
  const rawEmployeeIds = Array.isArray(body.employeeIds)
    ? body.employeeIds
    : [];
  if (
    rawEmployeeIds.length > 100 ||
    rawEmployeeIds.some(
      (id) => typeof id !== "string" || !mongoose.isValidObjectId(id),
    )
  ) {
    return invalidMeeting("Employee invitees contain invalid IDs");
  }
  const employeeIds = [
    ...new Set((rawEmployeeIds as string[]).map((id) => id.toLowerCase())),
  ];
  if (
    typeof body.externalEmails !== "undefined" &&
    !Array.isArray(body.externalEmails)
  ) {
    return invalidMeeting("External invitees must be a list of email addresses");
  }
  const rawExternalEmails = Array.isArray(body.externalEmails)
    ? body.externalEmails
    : [];
  if (rawExternalEmails.length > 50) {
    return invalidMeeting("A meeting can include at most 50 external email addresses");
  }
  if (rawExternalEmails.some((email) => typeof email !== "string")) {
    return invalidMeeting("External invitees must be email addresses");
  }
  const externalEmails = [
    ...new Set(
      (rawExternalEmails as string[]).map((email) => email.trim().toLowerCase()),
    ),
  ];
  if (
    externalEmails.some(
      (email) =>
        email.length > 254 ||
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email),
    )
  ) {
    return invalidMeeting("One or more external invitee email addresses are invalid");
  }
  if (employeeIds.length + externalEmails.length === 0) {
    return invalidMeeting("Select at least one employee or external invitee");
  }
  return {
    title,
    agenda,
    notes,
    meetingLink,
    startAt,
    endAt,
    timeZone,
    employeeIds,
    externalEmails,
  };
};
