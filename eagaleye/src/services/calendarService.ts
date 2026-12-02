import { api } from "./api";

export interface CalendarConnectionStatus {
  configured: boolean;
  connected: boolean;
  emailConfigured: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
}

export interface MeetingEmployee {
  _id: string;
  name: string;
  email: string;
  employeeCode: string;
}

export interface MeetingAttendee {
  email: string;
  name: string;
  kind: "employee" | "external";
}

export interface CompanyMeeting {
  _id: string;
  title: string;
  agenda: string;
  notes: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  meetLink: string;
  googleEventId?: string;
  googleEventLink?: string;
  attendees: MeetingAttendee[];
}

export interface CreateMeetingInput {
  title: string;
  agenda: string;
  notes: string;
  meetingLink: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  employeeIds: string[];
  externalEmails: string[];
}

export const calendarService = {
  getStatus: async (): Promise<CalendarConnectionStatus> => {
    return (await api.get("/api/calendar/google/status")).data.data as CalendarConnectionStatus;
  },
  connect: async (): Promise<string> => {
    const response = await api.post("/api/calendar/google/connect");
    return response.data.data.authorizationUrl as string;
  },
  getEmployees: async (): Promise<MeetingEmployee[]> => {
    const response = await api.get("/api/calendar/employees");
    return (Array.isArray(response.data.data?.items)
      ? response.data.data.items
      : []) as MeetingEmployee[];
  },
  getMeetings: async (): Promise<CompanyMeeting[]> => {
    const response = await api.get("/api/calendar/meetings");
    return (Array.isArray(response.data.data?.items)
      ? response.data.data.items
      : []) as CompanyMeeting[];
  },
  createMeeting: async (input: CreateMeetingInput): Promise<CompanyMeeting> => {
    return (await api.post("/api/calendar/meetings", input)).data.data as CompanyMeeting;
  },
};
