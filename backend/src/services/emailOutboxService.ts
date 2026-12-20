import { createHash, randomUUID } from "node:crypto";
import AttendanceRecord from "../models/AttendanceRecord";
import EmailOutbox from "../models/EmailOutbox";
import Employee from "../models/Employee";
import OfficePolicy from "../models/OfficePolicy";
import {
  getIndiaBusinessDate,
  getIndiaCalendarMonthRange,
} from "../utils/businessTime";
import { renderBrandedEmail } from "../utils/emailLayout";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import { escapeHtml } from "../utils/html";
import { shouldCancelShiftStartReminder } from "../utils/shiftReminderRules";
import { sendEmail } from "./emailService";
import { downloadOfficePolicyPdf } from "./officePolicyPdfService";

const emailBatchSize = 50;
const emailConcurrency = 10;
const maxAttempts = 8;
const leaseDurationMs = 5 * 60 * 1000;

const formatPolicyHtml = (content: string) =>
  `<ul style="margin:0;padding-left:20px;line-height:1.7">${content
    .split(/\r?\n/)
    .filter(Boolean)
    .map((point) => `<li>${escapeHtml(point)}</li>`)
    .join("")}</ul>`;

const buildPolicyMessage = (
  employeeName: string,
  content: string,
  includesPdf: boolean,
) => ({
  subject: "Hansaria Book Office Policy",
  text: `Hello ${employeeName},\n\nPlease review the current office policy:\n\n${content}${includesPdf ? "\n\nThe full policy PDF is attached." : ""}\n\nHansaria Book`,
  html: renderBrandedEmail({
    eyebrow: "Policy update",
    heading: "Office policy",
    preheader: "Please review the current office policy",
    bodyHtml: [
      `<p style="margin:0 0 14px">Hello ${escapeHtml(employeeName)}, please review the current office policy:</p>`,
      formatPolicyHtml(content),
      includesPdf
        ? `<p style="margin:14px 0 0">The full policy PDF is attached.</p>`
        : "",
    ].join(""),
    footerHtml: "Hansaria Book · HR Team",
  }),
});

const ignoreDuplicateBulkWrites = async (
  operations: Parameters<typeof EmailOutbox.bulkWrite>[0],
) => {
  try {
    const result = await EmailOutbox.bulkWrite(operations, { ordered: false });
    return result.upsertedCount;
  } catch (error) {
    const writeError = error as {
      code?: number;
      writeErrors?: Array<{ code?: number }>;
    };
    if (
      writeError.code === 11000 ||
      (writeError.writeErrors?.length &&
        writeError.writeErrors.every((entry) => entry.code === 11000))
    )
      return 0;
    throw error;
  }
};

const enqueueOfficePolicyForEmployees = async (policy, employees) => {
  const operations = employees
    .filter(
      (employee) => typeof employee.email === "string" && employee.email.trim(),
    )
    .map((employee) => {
      const message = buildPolicyMessage(
        employee.name,
        policy.content,
        Boolean(policy.pdfStoragePath),
      );
      return {
        updateOne: {
          filter: {
            tenantId: policy.tenantId,
            dedupeKey: `office-policy-${policy.version}-${employee.policyDeliveryGeneration || 0}-${employee._id}`,
          },
          update: {
            $setOnInsert: {
              tenantId: policy.tenantId,
              employeeId: employee._id,
              type: "OFFICE_POLICY",
              dedupeKey: `office-policy-${policy.version}-${employee.policyDeliveryGeneration || 0}-${employee._id}`,
              recipient: employee.email.trim().toLowerCase(),
              ...message,
              ...(policy.pdfStoragePath && {
                pdfStoragePath: policy.pdfStoragePath,
                pdfFilename: policy.pdfFilename || "office-policy.pdf",
              }),
              status: "PENDING",
              attempts: 0,
              nextAttemptAt: new Date(),
            },
          },
          upsert: true,
        },
      };
    });

  if (!operations.length) return 0;
  return ignoreDuplicateBulkWrites(operations);
};

interface MeetingInvitationDetails {
  title: string;
  agenda: string;
  notes: string;
  startAt: Date;
  endAt: Date;
  timeZone: string;
  meetingLink: string;
}

interface MeetingInvitationAttendee {
  email: string;
  name: string;
}

export const buildMeetingInvitationEmail = (
  meeting: MeetingInvitationDetails,
  attendee: MeetingInvitationAttendee,
) => {
  const dateFormatter = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: meeting.timeZone,
  });
  const start = dateFormatter.format(meeting.startAt);
  const end = dateFormatter.format(meeting.endAt);
  const greeting = attendee.name ? `Hello ${attendee.name},` : "Hello,";
  const agendaText = meeting.agenda ? `\nAgenda: ${meeting.agenda}` : "";
  const notesText = meeting.notes ? `\n\nDetails:\n${meeting.notes}` : "";
  const subject = `Meeting invitation: ${meeting.title}`;
  const text = `${greeting}\n\nYou are invited to ${meeting.title}.${agendaText}\n\nWhen: ${start} to ${end}\nJoin meeting: ${meeting.meetingLink}${notesText}\n\nHansaria Book`;
  const html = renderBrandedEmail({
    eyebrow: "Meeting invitation",
    heading: meeting.title,
    preheader: meeting.agenda || "You are invited to a meeting",
    bodyHtml: [
      `<p style="margin:0 0 14px">${escapeHtml(greeting)}</p>`,
      meeting.agenda
        ? `<p style="margin:0 0 14px"><strong>Agenda:</strong> ${escapeHtml(meeting.agenda)}</p>`
        : "",
      `<p style="margin:0 0 14px"><strong>When:</strong> ${escapeHtml(start)} – ${escapeHtml(end)}</p>`,
      `<p style="margin:0 0 14px"><a href="${escapeHtml(meeting.meetingLink)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#102a43;color:#fff;text-decoration:none;font-weight:700">Join meeting</a></p>`,
      meeting.notes
        ? `<p style="margin:0;white-space:pre-wrap">${escapeHtml(meeting.notes)}</p>`
        : "",
    ].join(""),
    footerHtml: "Hansaria Book · Meeting invitation",
  });
  return { subject, text, html };
};

export const enqueueMeetingInvitationEmails = async (
  tenantId: string,
  meetingId: string,
  meeting: MeetingInvitationDetails,
  attendees: MeetingInvitationAttendee[],
) => {
  const operations = attendees.map((attendee) => {
    const recipient = attendee.email.trim().toLowerCase();
    const dedupeKey = `meeting-invite-${meetingId}-${createHash("sha256")
      .update(recipient)
      .digest("hex")}`;
    const message = buildMeetingInvitationEmail(meeting, attendee);
    return {
      updateOne: {
        filter: { tenantId, dedupeKey },
        update: {
          $setOnInsert: {
            tenantId,
            meetingId,
            type: "MEETING_INVITE",
            dedupeKey,
            recipient,
            ...message,
            status: "PENDING",
            attempts: 0,
            nextAttemptAt: new Date(),
          },
        },
        upsert: true,
      },
    };
  });
  if (!operations.length) return 0;
  return ignoreDuplicateBulkWrites(operations);
};

export const buildShiftStartReminderEmail = (
  employee: { name: string },
  businessDate: string,
  shift: { name: string; startTime: string },
) => {
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${businessDate}T12:00:00+05:30`));
  const message = `Your ${shift.name} shift starts at ${shift.startTime} on ${dateLabel}. Our attendance records do not show a punch-in yet. Please punch in now. If you have already punched in, no further action is needed.`;
  return {
    subject: "Reminder: please punch in for your shift",
    text: `Hello ${employee.name},\n\n${message}\n\nHansaria Book`,
    html: renderBrandedEmail({
      eyebrow: "Shift reminder",
      heading: "Please punch in",
      preheader: message,
      bodyHtml: [
        `<p style="margin:0 0 14px">Hello ${escapeHtml(employee.name)},</p>`,
        `<p style="margin:0 0 14px">${escapeHtml(message)}</p>`,
      ].join(""),
      footerHtml: "Hansaria Book · Attendance",
    }),
  };
};

export const enqueueShiftStartReminderEmail = async (
  tenantId: string,
  employee: { _id: unknown; name: string; email: string },
  businessDate: string,
  shift: { name: string; startTime: string },
) => {
  const recipient = employee.email?.trim();
  if (!recipient || !isValidEmailAddress(recipient)) {
    console.warn(
      `Skipping shift start reminder for employee ${String(employee._id)}: registered email is invalid`,
    );
    return false;
  }
  const dedupeKey = `shift-start-warning-${businessDate}-${String(employee._id)}`;
  const message = buildShiftStartReminderEmail(employee, businessDate, shift);
  return (
    (await ignoreDuplicateBulkWrites([
      {
        updateOne: {
          filter: { tenantId, dedupeKey },
          update: {
            $setOnInsert: {
              tenantId,
              employeeId: employee._id,
              type: "SHIFT_START_WARNING",
              dedupeKey,
              recipient: recipient.toLowerCase(),
              ...message,
              status: "PENDING",
              attempts: 0,
              nextAttemptAt: new Date(),
            },
          },
          upsert: true,
        },
      },
    ])) > 0
  );
};

export const enqueueCurrentOfficePolicyEmails = async (
  tenantId: string,
  employeeIds?: string[],
  forceResend = false,
) => {
  const policy = await OfficePolicy.findOne({ tenantId }).lean();
  if (!policy) return 0;
  const employees = await Employee.find({
    tenantId,
    isActive: true,
    status: "ACTIVE",
    ...(employeeIds && { _id: { $in: employeeIds } }),
  })
    .select("_id name email policyDeliveryGeneration")
    .lean();
  return enqueueOfficePolicyForEmployees(
    forceResend
      ? { ...policy, version: `${policy.version}-${randomUUID()}` }
      : policy,
    employees,
  );
};

export const enqueueLatestOfficePolicyEmails = async () => {
  const policies = await OfficePolicy.find({}).lean();
  let queued = 0;
  for (const policy of policies) {
    const employees = await Employee.find({
      tenantId: policy.tenantId,
      isActive: true,
      status: "ACTIVE",
    })
      .select("_id name email policyDeliveryGeneration")
      .lean();
    queued += await enqueueOfficePolicyForEmployees(policy, employees);
  }
  return queued;
};

export const enqueueLateArrivalWarning = async (
  tenantId: string,
  employeeId: string,
  attendanceDate: Date,
) => {
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId,
    isActive: true,
    status: "ACTIVE",
  })
    .select("_id name email")
    .lean();
  if (!employee?.email?.trim()) return false;

  const {
    year,
    month,
    start: monthStart,
    end: nextMonthStart,
  } = getIndiaCalendarMonthRange(attendanceDate);
  const lateDays = await AttendanceRecord.countDocuments({
    tenantId,
    employeeId,
    date: { $gte: monthStart, $lt: nextMonthStart },
    lateMinutes: { $gt: 0 },
  });
  if (lateDays < 2) return false;

  const monthName = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(attendanceDate);
  const policy = await OfficePolicy.findOne({ tenantId })
    .select("content")
    .lean();
  const policyText = policy?.content
    ? `\n\nCurrent office policy:\n${policy.content}`
    : "\n\nPlease contact HR for the current office policy.";
  const policyHtml = policy?.content
    ? `<p style="margin:16px 0 8px"><strong>Current office policy</strong></p>${formatPolicyHtml(policy.content)}`
    : `<p style="margin:16px 0 0">Please contact HR for the current office policy.</p>`;
  const dedupeKey = `late-warning-${year}-${String(month).padStart(2, "0")}-${employee._id}`;

  await EmailOutbox.updateOne(
    { tenantId, dedupeKey },
    {
      $setOnInsert: {
        tenantId,
        employeeId: employee._id,
        type: "LATE_WARNING",
        dedupeKey,
        recipient: employee.email.trim().toLowerCase(),
        subject: "Warning: late arrivals recorded this month",
        text: `Hello ${employee.name},\n\nOur attendance records show late arrivals on at least two days in ${monthName}. Please check your attendance and assigned shift. If you believe a record is incorrect, contact HR.${policyText}\n\nHansaria Book`,
        html: renderBrandedEmail({
          eyebrow: "Attendance warning",
          heading: `Late arrivals in ${monthName}`,
          preheader: `Late arrivals recorded in ${monthName}`,
          bodyHtml: [
            `<p style="margin:0 0 14px;color:#b91c1c;font-weight:700">Warning: our attendance records show late arrivals on at least two days in ${escapeHtml(monthName)}.</p>`,
            `<p style="margin:0 0 14px">Please check your attendance and assigned shift. If you believe a record is incorrect, contact HR.</p>`,
            policyHtml,
          ].join(""),
          footerHtml: "Hansaria Book · HR Team",
        }),
        status: "PENDING",
        attempts: 0,
        nextAttemptAt: new Date(),
      },
    },
    { upsert: true },
  );
  return true;
};

const deliver = async (notification) => {
  try {
    if (notification.type === "SHIFT_START_WARNING") {
      const businessDate = notification.dedupeKey.match(
        /^shift-start-warning-(\d{4}-\d{2}-\d{2})-/,
      )?.[1];
      if (!notification.employeeId || !businessDate) {
        throw new Error("Shift reminder is missing its employee or business date");
      }
      const attendanceDate = getIndiaBusinessDate(
        new Date(`${businessDate}T12:00:00.000Z`),
      );
      const attendance = await AttendanceRecord.findOne({
        tenantId: notification.tenantId,
        employeeId: notification.employeeId,
        date: attendanceDate,
      })
        .select("punchInTime")
        .lean();
      if (shouldCancelShiftStartReminder(notification.type, attendance)) {
        await EmailOutbox.updateOne(
          {
            _id: notification._id,
            status: "SENDING",
            leaseId: notification.leaseId,
          },
          {
            $set: { status: "CANCELLED" },
            $unset: { leaseId: 1, leaseExpiresAt: 1 },
          },
        );
        return "skipped";
      }
    }

    const attachments = notification.pdfStoragePath
      ? [
          {
            filename: notification.pdfFilename || "office-policy.pdf",
            content: await downloadOfficePolicyPdf(notification.pdfStoragePath),
            contentType: "application/pdf",
          },
        ]
      : undefined;
    await sendEmail({
      to: notification.recipient,
      subject: notification.subject,
      text: notification.text,
      html: notification.html,
      ...(attachments && { attachments }),
    });
    await EmailOutbox.updateOne(
      {
        _id: notification._id,
        status: "SENDING",
        leaseId: notification.leaseId,
      },
      {
        $set: { status: "SENT", sentAt: new Date() },
        $unset: { leaseId: 1, leaseExpiresAt: 1, lastError: 1 },
      },
    );
    return "sent";
  } catch (error) {
    const attempts = notification.attempts;
    const retryDelayMs = Math.min(
      24 * 60 * 60 * 1000,
      60 * 1000 * 2 ** Math.min(attempts, 10),
    );
    await EmailOutbox.updateOne(
      {
        _id: notification._id,
        status: "SENDING",
        leaseId: notification.leaseId,
      },
      {
        $set: {
          status: attempts >= maxAttempts ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(Date.now() + retryDelayMs),
          lastError:
            error instanceof Error
              ? error.message.slice(0, 1000)
              : "Email delivery failed",
        },
        $unset: { leaseId: 1, leaseExpiresAt: 1 },
      },
    );
    console.error(
      `Email outbox delivery failed for notification ${notification._id}:`,
      error,
    );
    return attempts >= maxAttempts ? "failed" : "retry";
  }
};

export const processPendingEmailOutbox = async () => {
  const now = new Date();
  const claimableFilter = {
    $or: [
      { status: "PENDING" as const, nextAttemptAt: { $lte: now } },
      { status: "SENDING" as const, leaseExpiresAt: { $lte: now } },
    ],
  };
  const candidates = await EmailOutbox.find(claimableFilter)
    .sort({ createdAt: 1 })
    .limit(emailBatchSize)
    .select("_id")
    .lean();
  if (!candidates.length) return { claimed: 0, sent: 0, failed: 0 };

  const leaseId = randomUUID();
  await EmailOutbox.updateMany(
    {
      _id: { $in: candidates.map((notification) => notification._id) },
      ...claimableFilter,
    },
    {
      $set: {
        status: "SENDING",
        leaseId,
        leaseExpiresAt: new Date(now.getTime() + leaseDurationMs),
      },
      $inc: { attempts: 1 },
    },
  );
  const notifications = await EmailOutbox.find({ leaseId }).lean();

  let sent = 0;
  let failed = 0;
  for (let index = 0; index < notifications.length; index += emailConcurrency) {
    const results = await Promise.all(
      notifications.slice(index, index + emailConcurrency).map(deliver),
    );
    sent += results.filter((result) => result === "sent").length;
    failed += results.filter((result) => result === "failed").length;
  }
  return { claimed: notifications.length, sent, failed };
};
