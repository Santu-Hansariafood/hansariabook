export type ShiftReminderType = "SHIFT_START" | "SHIFT_END";

interface ReminderShift {
  startTime: string;
  endTime: string;
}

interface ReminderAttendance {
  punchInTime?: unknown;
  punchOutTime?: unknown;
}

export const hasRecordedPunchIn = (attendance: ReminderAttendance | null) =>
  Boolean(attendance?.punchInTime);

export const shouldCancelShiftStartReminder = (
  reminderType: string,
  attendance: ReminderAttendance | null,
) => reminderType === "SHIFT_START_WARNING" && hasRecordedPunchIn(attendance);

export const getShiftReminderType = (
  shift: ReminderShift,
  attendance: ReminderAttendance | null,
  currentTime: string,
  isNonWorkingDay: boolean,
): ShiftReminderType | null => {
  if (isNonWorkingDay) return null;
  if (currentTime === shift.startTime && !hasRecordedPunchIn(attendance)) {
    return "SHIFT_START";
  }
  if (
    currentTime === shift.endTime &&
    hasRecordedPunchIn(attendance) &&
    !attendance.punchOutTime
  ) {
    return "SHIFT_END";
  }
  return null;
};

const allowedPushHosts = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];

export const isAllowedPushEndpoint = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const endpoint = new URL(value);
    const hostname = endpoint.hostname.toLowerCase();
    return (
      endpoint.protocol === "https:" &&
      !endpoint.username &&
      !endpoint.password &&
      (allowedPushHosts.includes(hostname) ||
        hostname.endsWith(".push.services.mozilla.com") ||
        hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
};

export const isValidPushKey = (
  value: unknown,
  expectedLength: number,
): value is string =>
  typeof value === "string" &&
  value.length === expectedLength &&
  /^[A-Za-z0-9_-]+$/.test(value);
