import assert from "node:assert/strict";
import test from "node:test";
import { validateMeetingInput } from "./meetingValidation";

const validMeeting = {
  title: "Weekly review",
  agenda: "General meeting",
  notes: "Discuss project status",
  meetingLink: "",
  startAt: "2027-01-15T10:00:00+05:30",
  endAt: "2027-01-15T11:00:00+05:30",
  timeZone: "Asia/Kolkata",
  employeeIds: ["507f1f77bcf86cd799439011"],
  externalEmails: ["guest@example.com"],
};

test("normalizes title and external invitee addresses", () => {
  const meeting = validateMeetingInput(
    {
      ...validMeeting,
      title: " Weekly review ",
      agenda: " Interview ",
      meetingLink: " https://meet.example.com/room-1 ",
      externalEmails: [" Guest@Example.com "],
    },
    Date.parse("2027-01-01T00:00:00Z"),
  );
  assert.equal(meeting.title, "Weekly review");
  assert.equal(meeting.agenda, "Interview");
  assert.equal(meeting.meetingLink, "https://meet.example.com/room-1");
  assert.deepEqual(meeting.externalEmails, ["guest@example.com"]);
});

test("rejects invalid or insecure pasted meeting links and oversized agendas", () => {
  for (const meetingLink of [
    "not-a-url",
    "http://meet.example.com/room-1",
    "https://user:password@meet.example.com/room-1",
  ]) {
    assert.throws(
      () =>
        validateMeetingInput(
          { ...validMeeting, meetingLink },
          Date.parse("2027-01-01T00:00:00Z"),
        ),
      (error: { message?: string }) =>
        error.message?.includes("HTTPS URL") ?? false,
    );
  }
  assert.throws(
    () =>
      validateMeetingInput(
        { ...validMeeting, agenda: "a".repeat(121) },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("agenda") ?? false,
  );
});

test("rejects meetings with invalid dates or a non-positive duration", () => {
  assert.throws(
    () =>
      validateMeetingInput(
        { ...validMeeting, endAt: validMeeting.startAt },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("duration") ?? false,
  );
});

test("requires explicit time-zone offsets and a one-minute minimum duration", () => {
  assert.throws(
    () =>
      validateMeetingInput(
        { ...validMeeting, startAt: "2027-01-15T10:00:00" },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("start and end times") ?? false,
  );
  assert.throws(
    () =>
      validateMeetingInput(
        {
          ...validMeeting,
          endAt: "2027-01-15T10:00:30+05:30",
        },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("duration") ?? false,
  );
});

test("requires at least one valid invitee", () => {
  assert.throws(
    () =>
      validateMeetingInput(
        { ...validMeeting, employeeIds: [], externalEmails: [] },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("at least one") ?? false,
  );
});

test("rejects invalid external email addresses", () => {
  assert.throws(
    () =>
      validateMeetingInput(
        { ...validMeeting, externalEmails: ["not-an-email"] },
        Date.parse("2027-01-01T00:00:00Z"),
      ),
    (error: { message?: string }) =>
      error.message?.includes("email addresses are invalid") ?? false,
  );
});
