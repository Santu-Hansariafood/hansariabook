import assert from "node:assert/strict";
import test from "node:test";
import { getNextBirthday } from "./upcomingBirthdayService";

test("calculates birthdays in the next seven India calendar days", () => {
  const today = new Date("2026-12-02T10:00:00+05:30");
  assert.deepEqual(
    getNextBirthday(new Date("1990-12-02T00:00:00.000Z"), today),
    { date: "2026-12-02", daysUntil: 0 },
  );
  assert.deepEqual(
    getNextBirthday(new Date("1990-12-09T00:00:00.000Z"), today),
    { date: "2026-12-09", daysUntil: 7 },
  );
  assert.equal(
    getNextBirthday(new Date("1990-12-10T00:00:00.000Z"), today).daysUntil,
    8,
  );
});

test("rolls a past birthday into the next calendar year", () => {
  assert.deepEqual(
    getNextBirthday(
      new Date("1990-01-03T00:00:00.000Z"),
      new Date("2026-12-30T10:00:00+05:30"),
    ),
    { date: "2027-01-03", daysUntil: 4 },
  );
});
