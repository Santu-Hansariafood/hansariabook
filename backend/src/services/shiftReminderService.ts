import webPush = require("web-push");
import type { Types } from "mongoose";
import Employee from "../models/Employee";
import AttendanceRecord from "../models/AttendanceRecord";
import Holiday from "../models/Holiday";
import LeaveRequest from "../models/LeaveRequest";
import ShiftReminderDelivery from "../models/ShiftReminderDelivery";
import ShiftReminderSubscription from "../models/ShiftReminderSubscription";
import {
  getShiftReminderType,
  isAllowedPushEndpoint,
  isValidPushKey,
  type ShiftReminderType,
} from "../utils/shiftReminderRules";
import {
  enqueueShiftStartReminderEmail,
  processPendingEmailOutbox,
} from "./emailOutboxService";
import { isEmailConfigured } from "./emailService";

const timeZone = "Asia/Kolkata";

interface PopulatedShift {
  tenantId: Types.ObjectId;
  name: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

interface StoredPushSubscription {
  _id: Types.ObjectId;
  employeeId: Types.ObjectId;
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}

interface PushSubscriptionInput {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
}

const getPushConfiguration = () => {
  const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.WEB_PUSH_VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
};

export const getShiftReminderConfiguration = () => {
  const configuration = getPushConfiguration();
  return {
    enabled: Boolean(configuration),
    publicKey: configuration?.publicKey ?? null,
  };
};

const readSubscriptionInput = (value: unknown): PushSubscriptionInput => {
  if (
    typeof value !== "object" ||
    value === null ||
    !("endpoint" in value) ||
    !("keys" in value) ||
    !isAllowedPushEndpoint(value.endpoint) ||
    typeof value.keys !== "object" ||
    value.keys === null ||
    !("p256dh" in value.keys) ||
    !("auth" in value.keys) ||
    !isValidPushKey(value.keys.p256dh, 87) ||
    !isValidPushKey(value.keys.auth, 22)
  ) {
    throw {
      statusCode: 400,
      message: "A valid browser push subscription is required",
    };
  }
  const expirationTime =
    "expirationTime" in value &&
    typeof value.expirationTime === "number" &&
    Number.isFinite(value.expirationTime)
      ? value.expirationTime
      : null;
  return {
    endpoint: value.endpoint,
    expirationTime,
    keys: { p256dh: value.keys.p256dh, auth: value.keys.auth },
  };
};

const requirePushConfiguration = () => {
  const configuration = getPushConfiguration();
  if (!configuration) {
    throw {
      statusCode: 503,
      message: "Shift reminders are not configured on this server",
    };
  }
  webPush.setVapidDetails(
    configuration.subject,
    configuration.publicKey,
    configuration.privateKey,
  );
};

export const saveShiftReminderSubscription = async (
  tenantId: string,
  employeeId: string,
  value: unknown,
) => {
  requirePushConfiguration();
  const subscription = readSubscriptionInput(value);
  const existing = await ShiftReminderSubscription.findOne({
    endpoint: subscription.endpoint,
  }).select("tenantId employeeId");
  if (
    existing &&
    (existing.tenantId.toString() !== tenantId ||
      existing.employeeId.toString() !== employeeId)
  ) {
    throw {
      statusCode: 409,
      message: "This browser subscription is already linked to another account",
    };
  }
  await ShiftReminderSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint, tenantId, employeeId },
    { $set: subscription },
    { upsert: true, new: true, runValidators: true },
  );
};

export const removeShiftReminderSubscription = async (
  tenantId: string,
  employeeId: string,
  endpoint: unknown,
) => {
  if (!isAllowedPushEndpoint(endpoint)) {
    throw {
      statusCode: 400,
      message: "A valid browser push endpoint is required",
    };
  }
  await ShiftReminderSubscription.deleteOne({
    tenantId,
    employeeId,
    endpoint,
  });
};

const getIndiaDateAndTime = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
};

const isSunday = (businessDate: string) =>
  new Date(`${businessDate}T00:00:00.000Z`).getUTCDay() === 0;

const toSubscriptionPayload = (subscription: {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}) => ({
  endpoint: subscription.endpoint,
  expirationTime: subscription.expirationTime ?? null,
  keys: subscription.keys,
});

const isExpiredEndpointError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  (error.statusCode === 404 || error.statusCode === 410);

const sendPushReminder = async (
  employee: { _id: Types.ObjectId; tenantId: Types.ObjectId; name: string },
  businessDate: string,
  reminderType: ShiftReminderType,
  subscriptions: StoredPushSubscription[],
) => {
  try {
    await ShiftReminderDelivery.create({
      tenantId: employee.tenantId,
      employeeId: employee._id,
      businessDate,
      reminderType,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return;
    }
    throw error;
  }

  const isStart = reminderType === "SHIFT_START";
  const title = isStart ? "Shift starting now" : "Shift ending now";
  const body = isStart
    ? `Good morning ${employee.name}. Please remember to punch in.`
    : `Your shift has ended, ${employee.name}. Please remember to punch out.`;
  const payload = JSON.stringify({
    title,
    body,
    url: "/dashboard",
    tag: `shift-${businessDate}-${reminderType.toLowerCase()}`,
  });

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification(
          toSubscriptionPayload(subscription),
          payload,
          { TTL: 1800 },
        );
      } catch (error) {
        if (isExpiredEndpointError(error)) {
          await ShiftReminderSubscription.deleteOne({
            _id: subscription._id,
          });
          return;
        }
        console.error(
          `Unable to send ${reminderType.toLowerCase()} push reminder for employee ${String(employee._id)}:`,
          error,
        );
      }
    }),
  );
};

export const processShiftReminders = async (now = new Date()) => {
  const configuration = getPushConfiguration();
  const emailEnabled = isEmailConfigured();
  if (!configuration && !emailEnabled) return;
  if (configuration) {
    webPush.setVapidDetails(
      configuration.subject,
      configuration.publicKey,
      configuration.privateKey,
    );
  }

  const { date: businessDate, time } = getIndiaDateAndTime(now);
  const subscriptionsByEmployee = new Map<
    string,
    StoredPushSubscription[]
  >();
  if (configuration) {
    const subscriptions = await ShiftReminderSubscription.find({})
      .select("_id tenantId employeeId endpoint expirationTime keys")
      .lean();
    for (const subscription of subscriptions) {
      const employeeId = subscription.employeeId.toString();
      const keys = subscription.keys;
      if (!keys?.p256dh || !keys.auth) continue;
      const current = subscriptionsByEmployee.get(employeeId) ?? [];
      current.push({
        _id: subscription._id,
        employeeId: subscription.employeeId,
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime,
        keys: { p256dh: keys.p256dh, auth: keys.auth },
      });
      subscriptionsByEmployee.set(employeeId, current);
    }
  }

  const employees = await Employee.find({
    shiftId: { $exists: true, $ne: null },
    status: "ACTIVE",
    isActive: true,
  })
    .select("_id tenantId name email shiftId")
    .populate<{ shiftId: PopulatedShift | null }>({
      path: "shiftId",
      select: "tenantId name startTime endTime isActive",
    })
    .lean();
  if (!employees.length) return;

  const activeEmployeeIds = employees.map((employee) => employee._id);
  const dayStart = new Date(`${businessDate}T00:00:00.000Z`);
  const nextDayStart = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const [attendance, holidays, approvedLeaves] = await Promise.all([
    AttendanceRecord.find({
      employeeId: { $in: activeEmployeeIds },
      date: businessDate,
    })
      .select("employeeId punchInTime punchOutTime")
      .lean(),
    Holiday.find({
      tenantId: { $in: [...new Set(employees.map((employee) => employee.tenantId))] },
      date: businessDate,
    })
      .select("tenantId")
      .lean(),
    LeaveRequest.find({
      employeeId: { $in: activeEmployeeIds },
      status: "APPROVED",
      isActive: true,
      startDate: { $lt: nextDayStart },
      endDate: { $gte: dayStart },
    })
      .select("employeeId")
      .lean(),
  ]);
  const attendanceByEmployee = new Map(
    attendance.map((record) => [record.employeeId.toString(), record]),
  );
  const holidayTenants = new Set(holidays.map((holiday) => holiday.tenantId.toString()));
  const employeesOnLeave = new Set(
    approvedLeaves.map((request) => request.employeeId.toString()),
  );
  const nonWorkingSunday = isSunday(businessDate);

  const queuedEmails = await Promise.all(
    employees.map(async (employee) => {
      const shift = employee.shiftId;
      if (!shift || !shift.isActive) return false;
      if (shift.tenantId.toString() !== employee.tenantId.toString()) {
        console.warn(
          `Skipping shift reminder for employee ${employee._id}: assigned shift belongs to another workspace`,
        );
        return false;
      }
      const employeeId = employee._id.toString();
      const employeeAttendance = attendanceByEmployee.get(employeeId) ?? null;
      const nonWorkingDay =
        nonWorkingSunday ||
        holidayTenants.has(employee.tenantId.toString()) ||
        employeesOnLeave.has(employeeId);
      const reminderType = getShiftReminderType(
        shift,
        employeeAttendance,
        time,
        nonWorkingDay,
      );
      if (!reminderType) return false;

      let emailQueued = false;
      if (reminderType === "SHIFT_START" && emailEnabled) {
        emailQueued = await enqueueShiftStartReminderEmail(
          employee.tenantId.toString(),
          employee,
          businessDate,
          shift,
        );
      }
      const employeeSubscriptions =
        subscriptionsByEmployee.get(employeeId) ?? [];
      if (configuration && employeeSubscriptions.length) {
        await sendPushReminder(
          employee,
          businessDate,
          reminderType,
          employeeSubscriptions,
        );
      }
      return emailQueued;
    }),
  );
  const queuedCount = queuedEmails.filter(Boolean).length;
  if (queuedCount > 0) {
    void processPendingEmailOutbox().catch((error) => {
      console.error("Unable to start shift reminder email delivery:", error);
    });
  }
  return { emailsQueued: queuedCount };
};
