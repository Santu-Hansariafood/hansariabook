import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMeetingInvitationEmail,
  buildShiftStartReminderEmail,
} from "./emailOutboxService";

test("builds a safe invitation email with the meeting link, agenda, and IST time", () => {
  const message = buildMeetingInvitationEmail(
    {
      title: "<Interview>",
      agenda: "Candidate & team",
      notes: "Bring <portfolio>",
      startAt: new Date("2026-12-03T10:00:00+05:30"),
      endAt: new Date("2026-12-03T11:00:00+05:30"),
      timeZone: "Asia/Kolkata",
      meetingLink: "https://meet.example.com/room?token=a&guest=b",
    },
    { email: "guest@example.com", name: "Guest" },
  );
  assert.equal(message.subject, "Meeting invitation: <Interview>");
  assert.match(message.text, /Candidate & team/);
  assert.match(message.text, /3 December 2026/);
  assert.match(message.text, /https:\/\/meet\.example\.com\/room\?token=a&guest=b/);
  assert.match(message.html, /&lt;Interview&gt;/);
  assert.match(message.html, /Candidate &amp; team/);
  assert.match(
    message.html,
    /href="https:\/\/meet\.example\.com\/room\?token=a&amp;guest=b"/,
  );
  assert.match(message.html, /Bring &lt;portfolio&gt;/);
});

test("builds an employee-specific punch-in reminder and escapes profile content", () => {
  const message = buildShiftStartReminderEmail(
    { name: "<Employee>" },
    "2026-12-08",
    { name: "Morning & Day", startTime: "09:00" },
  );
  assert.equal(message.subject, "Reminder: please punch in for your shift");
  assert.match(message.text, /Morning & Day shift starts at 09:00/);
  assert.match(message.text, /do not show a punch-in yet/);
  assert.match(message.html, /&lt;Employee&gt;/);
  assert.match(message.html, /Morning &amp; Day/);
});
