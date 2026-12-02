import assert from "node:assert/strict";
import test from "node:test";
import { buildMeetingInvitationDescription } from "./meetingInvitationBranding";

test("adds the company identity and logo to meeting invitation details", () => {
  const description = buildMeetingInvitationDescription(
    {
      name: "Acme Ltd",
      tagline: "Building better",
      logoUrl: "https://cdn.example.com/acme.png",
    },
    "Planning session",
  );
  assert.match(description, /Acme Ltd/);
  assert.match(description, /Building better/);
  assert.match(description, /https:\/\/cdn\.example\.com\/acme\.png/);
  assert.match(description, /Planning session/);
});

test("escapes user-provided notes and brand values before adding them to HTML", () => {
  const description = buildMeetingInvitationDescription(
    { name: "<Company>", tagline: "A & B" },
    "<script>alert(1)</script>",
  );
  assert.match(description, /&lt;Company&gt;/);
  assert.match(description, /A &amp; B/);
  assert.doesNotMatch(description, /<script>/);
});

test("includes and escapes the agenda and pasted meeting link in the invitation", () => {
  const description = buildMeetingInvitationDescription(
    { name: "Acme Ltd" },
    "Bring the interview portfolio",
    "<Interview>",
    "https://meet.example.com/room-1",
  );
  assert.match(description, /&lt;Interview&gt;/);
  assert.match(description, /https:\/\/meet\.example\.com\/room-1/);
  assert.match(description, /Bring the interview portfolio/);
});
