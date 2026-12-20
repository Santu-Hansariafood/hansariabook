import assert from "node:assert/strict";
import test from "node:test";
import {
  getShiftReminderType,
  hasRecordedPunchIn,
  isAllowedPushEndpoint,
  isValidPushKey,
  shouldCancelShiftStartReminder,
} from "./shiftReminderRules";

const shift = { startTime: "09:00", endTime: "17:00" };

test("reminds an unpunched employee at shift start only on a working day", () => {
  assert.equal(getShiftReminderType(shift, null, "09:00", false), "SHIFT_START");
  assert.equal(
    getShiftReminderType(
      shift,
      { punchInTime: new Date("2026-12-20T03:00:00.000Z") },
      "09:00",
      false,
    ),
    null,
  );
  assert.equal(getShiftReminderType(shift, null, "09:00", true), null);
});

test("recognizes an existing punch-in so queued reminders can be suppressed", () => {
  assert.equal(hasRecordedPunchIn(null), false);
  assert.equal(hasRecordedPunchIn({ punchInTime: undefined }), false);
  assert.equal(
    hasRecordedPunchIn({ punchInTime: new Date("2026-12-20T03:00:00.000Z") }),
    true,
  );
  assert.equal(
    shouldCancelShiftStartReminder("SHIFT_START_WARNING", {
      punchInTime: new Date("2026-12-20T03:00:00.000Z"),
    }),
    true,
  );
  assert.equal(
    shouldCancelShiftStartReminder("SHIFT_START_WARNING", null),
    false,
  );
  assert.equal(
    shouldCancelShiftStartReminder("LATE_WARNING", {
      punchInTime: new Date("2026-12-20T03:00:00.000Z"),
    }),
    false,
  );
});

test("reminds after shift end only when punched in and not punched out", () => {
  assert.equal(
    getShiftReminderType(shift, { punchInTime: "09:02" }, "17:00", false),
    "SHIFT_END",
  );
  assert.equal(
    getShiftReminderType(
      shift,
      { punchInTime: "09:02", punchOutTime: "16:55" },
      "17:00",
      false,
    ),
    null,
  );
  assert.equal(getShiftReminderType(shift, null, "17:00", false), null);
});

test("accepts only HTTPS endpoints hosted by supported push services", () => {
  assert.equal(
    isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/subscription"),
    true,
  );
  assert.equal(
    isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/a"),
    true,
  );
  assert.equal(isAllowedPushEndpoint("http://fcm.googleapis.com/subscription"), false);
  assert.equal(isAllowedPushEndpoint("https://localhost/subscription"), false);
  assert.equal(isAllowedPushEndpoint("https://example.com/subscription"), false);
});

test("accepts base64url push encryption keys", () => {
  assert.equal(isValidPushKey("a".repeat(87), 87), true);
  assert.equal(isValidPushKey("a".repeat(22), 22), true);
  assert.equal(isValidPushKey("bad/key", 87), false);
});
