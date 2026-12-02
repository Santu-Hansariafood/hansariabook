import { createHash, randomBytes, randomUUID } from "node:crypto";
import Employee from "../models/Employee";
import GoogleCalendarIntegration from "../models/GoogleCalendarIntegration";
import GoogleOAuthState from "../models/GoogleOAuthState";
import Tenant from "../models/Tenant";
import User from "../models/User";
import { getCompanyLogoUrl } from "./companyLogoService";
import {
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
} from "./googleCalendarCrypto";
import type { ValidatedMeetingInput } from "./meetingValidation";
import { buildMeetingInvitationDescription } from "./meetingInvitationBranding";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_API_BASE = "https://www.googleapis.com/calendar/v3";
const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

interface GoogleSettings {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
}

interface GoogleCalendarEvent {
  id?: string;
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: {
    createRequest?: { status?: { statusCode?: string } };
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
}

interface PendingOAuthState {
  tenantId: string;
  userId: string;
  frontendOrigin: string;
}

const getGoogleSettings = (): GoogleSettings => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) {
    throw {
      statusCode: 503,
      message: "Google Calendar integration is not configured",
    };
  }
  return { clientId, clientSecret, redirectUri };
};

export const isGoogleCalendarConfigured = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() &&
      process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim(),
  );

const googleRequest = async <T>(
  url: string,
  init: RequestInit,
  errorMessage: string,
): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw { statusCode: 502, message: errorMessage };
  }
  let payload: T;
  try {
    payload = (await response.json()) as T;
  } catch {
    throw { statusCode: 502, message: errorMessage };
  }
  if (!response.ok) {
    throw { statusCode: 502, message: errorMessage };
  }
  return payload;
};

export const getGoogleCalendarStatus = async (tenantId: string) => {
  const integration = await GoogleCalendarIntegration.findOne({ tenantId })
    .select("accountEmail connectedAt")
    .lean();
  return {
    configured: isGoogleCalendarConfigured(),
    connected: Boolean(integration),
    accountEmail: integration?.accountEmail ?? null,
    connectedAt: integration?.connectedAt ?? null,
  };
};

export const createGoogleOAuthUrl = async (
  tenantId: string,
  userId: string,
  frontendOrigin: string,
) => {
  const settings = getGoogleSettings();
  const state = randomBytes(32).toString("base64url");
  await GoogleOAuthState.create({
    stateHash: createHash("sha256").update(state).digest("hex"),
    tenantId,
    userId,
    frontendOrigin,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  const url = new URL(GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: settings.redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return url.toString();
};

export const consumeGoogleOAuthState = async (
  state: string | undefined,
): Promise<PendingOAuthState> => {
  if (!state || state.length > 200) {
    throw { statusCode: 400, message: "Google authorization state is invalid or expired" };
  }
  const stateHash = createHash("sha256").update(state).digest("hex");
  const pending = await GoogleOAuthState.findOneAndUpdate(
    {
      stateHash,
      expiresAt: { $gt: new Date() },
      consumedAt: { $exists: false },
    },
    { $set: { consumedAt: new Date() } },
    { new: true },
  ).lean();
  if (!pending) {
    throw { statusCode: 400, message: "Google authorization state is invalid or expired" };
  }
  return {
    tenantId: pending.tenantId.toString(),
    userId: pending.userId.toString(),
    frontendOrigin: pending.frontendOrigin,
  };
};

export const completeGoogleOAuth = async (
  pending: PendingOAuthState,
  code: string,
) => {
  const settings = getGoogleSettings();
  const [user, tenant] = await Promise.all([
    User.findOne({
      _id: pending.userId,
      tenantId: pending.tenantId,
      role: { $in: ["admin", "hr"] },
      isActive: true,
    }).select("_id"),
    Tenant.findOne({ _id: pending.tenantId, isActive: true }).select("_id"),
  ]);
  if (!user || !tenant) {
    throw { statusCode: 403, message: "The workspace account is no longer active" };
  }
  const tokens = await googleRequest<GoogleTokenResponse>(
    GOOGLE_TOKEN_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        redirect_uri: settings.redirectUri,
        grant_type: "authorization_code",
      }),
    },
    "Google authorization could not be completed",
  );
  if (!tokens.access_token) {
    throw { statusCode: 502, message: "Google did not return an access token" };
  }
  const profile = await googleRequest<{
    email?: string;
    email_verified?: boolean;
    hd?: string;
  }>(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { Authorization: `Bearer ${tokens.access_token}` } },
    "The connected Google account could not be verified",
  );
  if (!profile.email || !profile.email_verified || !profile.hd) {
    throw {
      statusCode: 400,
      message: "Connect a verified Google Workspace account to book company meetings",
    };
  }
  const existing = await GoogleCalendarIntegration.findOne({
    tenantId: pending.tenantId,
  }).select("+encryptedRefreshToken");
  const refreshToken =
    tokens.refresh_token ??
    (existing
      ? decryptGoogleRefreshToken(existing.encryptedRefreshToken)
      : undefined);
  if (!refreshToken) {
    throw {
      statusCode: 502,
      message: "Google did not grant offline access; reconnect the calendar",
    };
  }
  await GoogleCalendarIntegration.updateOne(
    { tenantId: pending.tenantId },
    {
      $set: {
        encryptedRefreshToken: encryptGoogleRefreshToken(refreshToken),
        accountEmail: profile.email.toLowerCase(),
        calendarId: "primary",
        connectedAt: new Date(),
        connectedBy: pending.userId,
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
};

const getAccessToken = async (tenantId: string) => {
  const settings = getGoogleSettings();
  const integration = await GoogleCalendarIntegration.findOne({ tenantId })
    .select("+encryptedRefreshToken calendarId")
    .lean();
  if (!integration) {
    throw {
      statusCode: 409,
      message: "Connect a Google Calendar account before creating a meeting",
    };
  }
  const refreshToken = decryptGoogleRefreshToken(
    integration.encryptedRefreshToken,
  );
  const tokens = await googleRequest<GoogleTokenResponse>(
    GOOGLE_TOKEN_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    },
    "Google Calendar authorization failed; reconnect the company calendar",
  );
  if (!tokens.access_token) {
    throw {
      statusCode: 502,
      message: "Google Calendar did not return an access token",
    };
  }
  return { accessToken: tokens.access_token, calendarId: integration.calendarId };
};

const getMeetLink = (event: GoogleCalendarEvent) =>
  event.hangoutLink ??
  event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === "video",
  )?.uri;

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const createGoogleMeetEvent = async (
  tenantId: string,
  input: ValidatedMeetingInput,
  attendees: Array<{ email: string; name: string; kind: "employee" | "external" }>,
) => {
  const [company, { accessToken, calendarId }] = await Promise.all([
    Tenant.findOne({ _id: tenantId, isActive: true })
      .select("name tagline logoPath")
      .lean(),
    getAccessToken(tenantId),
  ]);
  if (!company) {
    throw { statusCode: 404, message: "Company details are not available" };
  }
  const description = buildMeetingInvitationDescription(
    {
      name: company.name,
      tagline: company.tagline ?? "",
      logoUrl: company.logoPath
        ? getCompanyLogoUrl(company.logoPath)
        : "",
    },
    input.notes,
    input.agenda,
    input.meetingLink,
  );
  const calendarPath = encodeURIComponent(calendarId);
  const eventUrl = `${GOOGLE_API_BASE}/calendars/${calendarPath}/events`;
  const event = await googleRequest<GoogleCalendarEvent>(
    `${eventUrl}?conferenceDataVersion=1&sendUpdates=all`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: input.title,
        description,
        start: { dateTime: input.startAt.toISOString(), timeZone: input.timeZone },
        end: { dateTime: input.endAt.toISOString(), timeZone: input.timeZone },
        attendees: attendees.map(({ email, name }) => ({
          email,
          displayName: name || undefined,
        })),
        ...(!input.meetingLink && {
          conferenceData: {
            createRequest: {
              requestId: randomUUID(),
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      }),
    },
    "Google Calendar could not create the meeting",
  );
  if (!event.id) {
    throw { statusCode: 502, message: "Google Calendar returned no event ID" };
  }

  let resolvedEvent = event;
  if (!input.meetingLink) {
    for (
      let attempt = 0;
      attempt < 4 && !getMeetLink(resolvedEvent);
      attempt += 1
    ) {
      if (
        resolvedEvent.conferenceData?.createRequest?.status?.statusCode ===
        "failure"
      ) {
        break;
      }
      await wait(750);
      resolvedEvent = await googleRequest<GoogleCalendarEvent>(
        `${eventUrl}/${encodeURIComponent(event.id)}?conferenceDataVersion=1`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        "Google Calendar could not retrieve the meeting link",
      );
    }
  }
  const meetLink = input.meetingLink || getMeetLink(resolvedEvent);
  if (!meetLink || !resolvedEvent.htmlLink) {
    await deleteGoogleCalendarEvent(
      tenantId,
      event.id,
      accessToken,
      calendarId,
    );
    throw {
      statusCode: 502,
      message: "Google did not generate a Meet link; no meeting was booked",
    };
  }
  return {
    googleEventId: event.id,
    googleEventLink: resolvedEvent.htmlLink,
    meetLink,
  };
};

export const deleteGoogleCalendarEvent = async (
  tenantId: string,
  eventId: string,
  existingAccessToken?: string,
  existingCalendarId?: string,
) => {
  let accessToken = existingAccessToken;
  let calendarId = existingCalendarId;
  if (!accessToken || !calendarId) {
    const token = await getAccessToken(tenantId);
    accessToken = token.accessToken;
    calendarId = token.calendarId;
  }
  let response: Response;
  try {
    response = await fetch(
      `${GOOGLE_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
    );
  } catch {
    throw { statusCode: 502, message: "Google Calendar could not remove the unbooked event" };
  }
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw { statusCode: 502, message: "Google Calendar could not remove the unbooked event" };
  }
};

export const resolveMeetingAttendees = async (
  tenantId: string,
  input: ValidatedMeetingInput,
) => {
  const employees = input.employeeIds.length
    ? await Employee.find({
        _id: { $in: input.employeeIds },
        tenantId,
        isActive: true,
        status: "ACTIVE",
      })
        .select("name email")
        .lean()
    : [];
  if (employees.length !== input.employeeIds.length) {
    throw {
      statusCode: 400,
      message: "One or more selected employees are not active in this workspace",
    };
  }
  if (employees.some((employee) => !employee.email?.trim())) {
    throw {
      statusCode: 400,
      message: "Every selected employee must have an email address to receive meeting invitations",
    };
  }
  const employeeAttendees = employees.map((employee) => ({
    email: employee.email.toLowerCase(),
    name: employee.name,
    kind: "employee" as const,
  }));
  const existingEmails = new Set(
    employeeAttendees.map((attendee) => attendee.email),
  );
  const externalAttendees = input.externalEmails
    .filter((email) => !existingEmails.has(email))
    .map((email) => ({
      email,
      name: "",
      kind: "external" as const,
    }));
  const attendees = [...employeeAttendees, ...externalAttendees];
  if (attendees.length > 100) {
    throw {
      statusCode: 400,
      message: "A meeting can include at most 100 unique invitees",
    };
  }
  return attendees;
};

export type MeetingAttendee = Awaited<
  ReturnType<typeof resolveMeetingAttendees>
>[number];
