import cron from "node-cron";
import { removeExpiredAttendanceFaceImages } from "./attendanceImageRetentionService";
import {
  sendPreviousMonthAttendanceReports,
  sendPreviousWeekAttendanceReports,
} from "./attendanceReportService";
import { isEmailConfigured } from "./emailService";
import { isFaceStorageConfigured } from "./faceProfileService";
import { sendTodayBirthdayNotifications } from "./birthdayNotificationService";
import {
  enqueueLatestOfficePolicyEmails,
  processPendingEmailOutbox,
} from "./emailOutboxService";
import { processMissedPunchOuts } from "./missedPunchOutService";
import {
  getShiftReminderConfiguration,
  processShiftReminders,
} from "./shiftReminderService";

const reportTimeZone = "Asia/Kolkata";
const scheduledTasks: ReturnType<typeof cron.schedule>[] = [];
let started = false;

const runScheduledJob = (name: string, job: () => Promise<unknown>) => {
  void job().catch((error) => {
    console.error(`Scheduled ${name} job failed:`, error);
  });
};

export const startAttendanceScheduler = () => {
  if (started) return;
  started = true;

  scheduledTasks.push(
    cron.schedule(
      "*/15 * * * *",
      () =>
        runScheduledJob(
          "missed punch-out attendance",
          processMissedPunchOuts,
        ),
      { timezone: reportTimeZone },
    ),
  );

  const pushRemindersEnabled = getShiftReminderConfiguration().enabled;
  const shiftReminderEmailsEnabled = isEmailConfigured();
  if (pushRemindersEnabled || shiftReminderEmailsEnabled) {
    scheduledTasks.push(
      cron.schedule(
        "* * * * *",
        () => runScheduledJob("shift reminders", processShiftReminders),
        { timezone: reportTimeZone },
      ),
    );
    console.log(
      `Shift reminder checks are scheduled (${[
        pushRemindersEnabled && "push notifications",
        shiftReminderEmailsEnabled && "punch-in emails",
      ]
        .filter(Boolean)
        .join(" and ")}).`,
    );
  } else {
    console.warn(
      "Shift reminders are disabled until Web Push or SMTP is configured.",
    );
  }

  if (isEmailConfigured()) {
    scheduledTasks.push(
      cron.schedule(
        "0 8 * * 1",
        () =>
          runScheduledJob(
            "weekly attendance email",
            sendPreviousWeekAttendanceReports,
          ),
        { timezone: reportTimeZone },
      ),
      cron.schedule(
        "0 8 1 * *",
        () =>
          runScheduledJob(
            "monthly attendance email",
            sendPreviousMonthAttendanceReports,
          ),
        { timezone: reportTimeZone },
      ),
      cron.schedule(
        "0 8 * * *",
        () => runScheduledJob("birthday email", sendTodayBirthdayNotifications),
        { timezone: reportTimeZone },
      ),
      cron.schedule(
        "* * * * *",
        () =>
          runScheduledJob("email outbox delivery", processPendingEmailOutbox),
        { timezone: reportTimeZone },
      ),
      cron.schedule(
        "0 * * * *",
        () =>
          runScheduledJob(
            "office policy email queue",
            enqueueLatestOfficePolicyEmails,
          ),
        { timezone: reportTimeZone },
      ),
    );
    console.log(
      "Attendance reports, missed-punch checks, birthday emails, office policy notices, and email retries are scheduled.",
    );
  } else {
    console.warn(
      "Attendance emails and birthday notifications are disabled until SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and MAIL_FROM are configured.",
    );
  }

  if (isFaceStorageConfigured()) {
    scheduledTasks.push(
      cron.schedule(
        "0 3 * * *",
        () =>
          runScheduledJob(
            "attendance image retention",
            removeExpiredAttendanceFaceImages,
          ),
        { timezone: reportTimeZone },
      ),
    );
    console.log(
      "Private attendance face images will be cleaned up daily after 90 days.",
    );
  } else {
    console.warn(
      "Attendance face-image cleanup is disabled until Supabase server credentials are configured.",
    );
  }
};

export const stopAttendanceScheduler = () => {
  scheduledTasks.forEach((task) => task.stop());
  scheduledTasks.length = 0;
  started = false;
};
