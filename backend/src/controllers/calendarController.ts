import { getAllowedOrigins } from "../config/environment";
import Employee from "../models/Employee";
import Meeting from "../models/Meeting";
import {
  completeGoogleOAuth,
  consumeGoogleOAuthState,
  createGoogleOAuthUrl,
  createGoogleMeetEvent,
  deleteGoogleCalendarEvent,
  getGoogleCalendarStatus,
  resolveMeetingAttendees,
} from "../services/googleCalendarService";
import { validateMeetingInput } from "../services/meetingValidation";
import {
  enqueueMeetingInvitationEmails,
} from "../services/emailOutboxService";
import { isEmailConfigured } from "../services/emailService";
import { assertEmployeeAccess } from "../utils/hrEmployeeAccess";

const getTenantId = (req): string => {
  if (!req.user?.tenantId) {
    throw { statusCode: 403, message: "A workspace is required for calendar access" };
  }
  return req.user.tenantId;
};

export const getCalendarStatus = async (req, res) => {
  const status = await getGoogleCalendarStatus(getTenantId(req));
  res.json({
    success: true,
    data: { ...status, emailConfigured: isEmailConfigured() },
  });
};

export const startGoogleCalendarConnection = async (req, res) => {
  const allowedOrigins = getAllowedOrigins();
  const requestOrigin = req.get("origin");
  if (requestOrigin && !allowedOrigins.includes(requestOrigin)) {
    throw { statusCode: 400, message: "The requesting application origin is not allowed" };
  }
  const frontendOrigin = requestOrigin || allowedOrigins[0];
  if (!frontendOrigin) {
    throw { statusCode: 503, message: "No frontend origin is configured for Google Calendar" };
  }
  const authorizationUrl = await createGoogleOAuthUrl(
    getTenantId(req),
    req.user.userId,
    frontendOrigin,
  );
  res.json({ success: true, data: { authorizationUrl } });
};

export const handleGoogleCalendarCallback = async (req, res, next) => {
  let pending;
  try {
    pending = await consumeGoogleOAuthState(
      typeof req.query.state === "string" ? req.query.state : undefined,
    );
  } catch (error) {
    return next(error);
  }
  const redirect = (result: string) =>
    res.redirect(
      `${pending.frontendOrigin}/admin/meetings?calendar=${encodeURIComponent(result)}`,
    );
  if (req.query.error) return redirect("cancelled");
  if (typeof req.query.code !== "string" || !req.query.code) {
    return redirect("error");
  }
  try {
    await completeGoogleOAuth(pending, req.query.code);
    return redirect("connected");
  } catch (error) {
    console.error("Google Calendar account connection failed", {
      tenantId: pending.tenantId,
      errorName: error instanceof Error ? error.name : "ServiceError",
      statusCode:
        typeof error === "object" && error !== null && "statusCode" in error
          ? error.statusCode
          : undefined,
    });
    return redirect("error");
  }
};

export const listMeetings = async (req, res) => {
  const tenantId = getTenantId(req);
  const allowedEmployeeEmails: string[] =
    req.user.role === "hr"
      ? (await Employee.find({
          _id: { $in: req.user.employeeIds ?? [] },
          tenantId,
        }).distinct("email")).filter(Boolean)
      : [];
  const meetings = await Meeting.find({
    tenantId,
    startAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    ...(req.user.role === "hr" && {
      $or: [
        { createdBy: req.user.userId },
        {
          attendees: {
            $elemMatch: {
              kind: "employee",
              email: { $in: allowedEmployeeEmails },
            },
          },
        },
      ],
    }),
  })
    .sort({ startAt: 1 })
    .limit(100)
    .lean();
  const visibleMeetings =
    req.user.role === "hr"
      ? meetings.map((meeting) => ({
          ...meeting,
          attendees: meeting.attendees.filter(
            (attendee) =>
              attendee.kind !== "employee" ||
              allowedEmployeeEmails.includes(attendee.email),
          ),
        }))
      : meetings;
  res.json({ success: true, data: { items: visibleMeetings } });
};

export const listMeetingEmployees = async (req, res) => {
  const employees = await Employee.find({
    tenantId: getTenantId(req),
    isActive: true,
    status: "ACTIVE",
    email: { $type: "string", $regex: /\S/ },
    ...(req.user.role === "hr" && {
      _id: { $in: req.user.employeeIds ?? [] },
    }),
  })
    .select("name email employeeCode")
    .sort({ name: 1 })
    .lean();
  res.json({ success: true, data: { items: employees } });
};

export const createMeeting = async (req, res) => {
  const tenantId = getTenantId(req);
  const input = validateMeetingInput(req.body);
  input.employeeIds.forEach((employeeId) =>
    assertEmployeeAccess(req.user, employeeId),
  );
  const attendees = await resolveMeetingAttendees(tenantId, input);
  const calendarStatus = await getGoogleCalendarStatus(tenantId);
  const useGoogleCalendar =
    calendarStatus.connected && calendarStatus.configured;
  if (!useGoogleCalendar && !input.meetingLink) {
    throw {
      statusCode: 400,
      message: "Paste a Zoom, Google Meet, or other HTTPS meeting link to book without Google Calendar",
    };
  }
  if (!useGoogleCalendar && !isEmailConfigured()) {
    throw {
      statusCode: 503,
      message: "Configure SMTP email delivery before booking meetings without Google Calendar",
    };
  }
  const googleEvent: {
    googleEventId?: string;
    googleEventLink?: string;
    meetLink: string;
  } = useGoogleCalendar
    ? await createGoogleMeetEvent(tenantId, input, attendees)
    : { meetLink: input.meetingLink };

  try {
    const meeting = await Meeting.create({
      tenantId,
      createdBy: req.user.userId,
      ...googleEvent,
      title: input.title,
      agenda: input.agenda,
      notes: input.notes,
      startAt: input.startAt,
      endAt: input.endAt,
      timeZone: input.timeZone,
      attendees,
    });
    if (!useGoogleCalendar) {
      try {
        await enqueueMeetingInvitationEmails(
          tenantId,
          meeting._id.toString(),
          {
            title: input.title,
            agenda: input.agenda,
            notes: input.notes,
            startAt: input.startAt,
            endAt: input.endAt,
            timeZone: input.timeZone,
            meetingLink: input.meetingLink,
          },
          attendees,
        );
      } catch (error) {
        console.error("Meeting was saved but invitation emails could not be queued", {
          tenantId,
          meetingId: meeting._id.toString(),
          errorName: error instanceof Error ? error.name : "ServiceError",
        });
        throw {
          statusCode: 503,
          message: "Meeting was saved, but invitation emails could not be queued. Contact your administrator before retrying.",
        };
      }
    }
    res.status(201).json({ success: true, data: meeting });
  } catch (error) {
    if (googleEvent.googleEventId) {
      try {
        await deleteGoogleCalendarEvent(tenantId, googleEvent.googleEventId);
      } catch (cleanupError) {
        console.error("Unable to remove the Google Calendar event after save failure", {
          tenantId,
          errorName:
            cleanupError instanceof Error ? cleanupError.name : "ServiceError",
        });
      }
    }
    throw error;
  }
};
