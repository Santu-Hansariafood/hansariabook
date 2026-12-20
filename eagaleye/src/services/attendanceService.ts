import { api } from "./api";
import type {
  AttendanceRecord,
  AttendanceLocationHistory,
  AttendanceLocationTrackingStatus,
  AttendanceSummary,
  GeoLocation,
  PaginatedResult,
  TodayAttendanceData,
} from "../types";

export interface AttendanceTimeUpdate {
  punchInTime: string | null;
  punchOutTime: string | null;
  status: AttendanceRecord["status"];
  fineAmount: number;
  reason?: string;
}

export interface MonthlyAttendanceRow {
  employeeName: string;
  employeeCode: string;
  date: string;
  punchInTime: string | null;
  punchOutTime: string | null;
  status: AttendanceRecord["status"] | "UNMARKED";
  fineAmount: number;
  overtimeMinutes: number;
  leave: string;
}

export interface FaceAttendanceChallenge {
  challengeId: string;
  prompt: string;
  expiresAt: string;
}

export interface FaceCameraGuidance {
  ready: boolean;
  message: string;
}

export interface AttendanceKioskStatus {
  attendanceLocked: boolean;
  nonWorkingDay: TodayAttendanceData["nonWorkingDay"];
}

export interface KioskFacePunchResult {
  employee: { name: string; employeeCode: string };
  action: "PUNCH_IN" | "PUNCH_OUT";
  punchedAt: string;
}

export interface AttendanceSelfieConsent {
  consented: boolean;
  consentedAt: string | null;
}

export const attendanceService = {
  getRecords: async (
    page = 1,
    limit = 20,
    date?: string,
    employeeId?: string,
    includeFaceImages = false,
    month?: number,
    year?: number,
  ): Promise<PaginatedResult<AttendanceRecord>> => {
    const payload = (
      await api.get("/api/attendance-records", {
        params: { page, limit, date, employeeId, includeFaceImages, month, year },
      })
    ).data.data;
    const pagination = payload?.pagination;
    return {
      items: Array.isArray(payload?.items) ? payload.items : [],
      pagination: {
        total: pagination?.total ?? 0,
        page: pagination?.page ?? page,
        limit: pagination?.limit ?? limit,
        totalPages: pagination?.totalPages ?? pagination?.pages ?? 0,
      },
    };
  },
  getSelfieConsent: async (): Promise<AttendanceSelfieConsent> => {
    const data = (await api.get("/api/attendance/selfie-consent")).data?.data;
    if (
      typeof data?.consented !== "boolean" ||
      (data.consentedAt !== null && typeof data.consentedAt !== "string")
    ) {
      throw new Error("The attendance selfie consent response was invalid.");
    }
    return data as AttendanceSelfieConsent;
  },
  setSelfieConsent: async (
    consent: boolean,
  ): Promise<AttendanceSelfieConsent> => {
    const data = (
      await api.post("/api/attendance/selfie-consent", { consent })
    ).data?.data;
    if (
      typeof data?.consented !== "boolean" ||
      (data.consentedAt !== null && typeof data.consentedAt !== "string")
    ) {
      throw new Error("The attendance selfie consent response was invalid.");
    }
    return data as AttendanceSelfieConsent;
  },
  getTodayRecord: async (employeeId?: string): Promise<TodayAttendanceData> => {
    const response = (
      await api.get("/api/attendance/today", { params: { employeeId } })
    ).data;
    if (typeof response?.attendanceLocked !== "boolean") {
      throw new Error("The attendance lock status response was invalid.");
    }
    const nonWorkingDay =
      response.nonWorkingDay?.type === "SUNDAY" ||
      response.nonWorkingDay?.type === "HOLIDAY"
        ? (response.nonWorkingDay as TodayAttendanceData["nonWorkingDay"])
        : null;
    return {
      record: (response.data ?? null) as AttendanceRecord | null,
      attendanceLocked: response.attendanceLocked,
      nonWorkingDay,
      officeLocationRequired: response.officeLocationRequired === true,
      officeLocationRadiusMeters:
        typeof response.officeLocationRadiusMeters === "number"
          ? response.officeLocationRadiusMeters
          : 500,
      officeLocation: response.officeLocation ?? null,
    };
  },
  update: async (
    id: string,
    data: AttendanceTimeUpdate,
  ): Promise<AttendanceRecord> => {
    return (await api.put(`/api/attendance/${id}`, data)).data
      .data as AttendanceRecord;
  },
  saveStationEntry: async (
    employeeId: string,
    date: string,
    punchInTime: string,
    punchOutTime: string,
  ): Promise<AttendanceRecord> =>
    (
      await api.post("/api/attendance/station-entry", {
        employeeId,
        date,
        punchInTime,
        punchOutTime,
      })
    ).data.data as AttendanceRecord,
  approveStationRecord: async (id: string): Promise<AttendanceRecord> =>
    (
      await api.patch(`/api/attendance/${id}/station-approval`)
    ).data.data as AttendanceRecord,
  approveStationRecordsForDate: async (
    date: string,
    employeeId?: string,
  ): Promise<number> => {
    const approvedCount: unknown = (
      await api.patch("/api/attendance/station-approval/bulk", {
        date,
        employeeId,
      })
    ).data.data?.approvedCount;
    if (
      typeof approvedCount !== "number" ||
      !Number.isSafeInteger(approvedCount) ||
      approvedCount < 0
    ) {
      throw new Error("The station approval response was invalid.");
    }
    return approvedCount;
  },
  getMonthlyReport: async (
    month: number,
    year: number,
  ): Promise<MonthlyAttendanceRow[]> => {
    const data = (
      await api.get("/api/attendance/monthly-report", {
        params: { month, year },
      })
    ).data.data;
    if (!Array.isArray(data)) {
      throw new Error("The monthly attendance report response was invalid.");
    }
    return data as MonthlyAttendanceRow[];
  },
  punchIn: async (
    employeeId: string,
    location?: GeoLocation,
    deviceType = "mobile",
    locationConsent = false,
  ): Promise<AttendanceRecord> => {
    return (
      await api.post("/api/attendance/punch-in", {
        employeeId,
        location,
        deviceType,
        locationConsent,
      })
    ).data.data as AttendanceRecord;
  },
  punchOut: async (
    employeeId: string,
    location?: GeoLocation,
    deviceType = "mobile",
    locationConsent = false,
  ): Promise<AttendanceRecord> => {
    return (
      await api.post("/api/attendance/punch-out", {
        employeeId,
        location,
        deviceType,
        locationConsent,
      })
    ).data.data as AttendanceRecord;
  },
  punchWithFace: async (
    challengeId: string,
    frames: Blob[],
    location?: GeoLocation,
  ): Promise<AttendanceRecord> => {
    const formData = new FormData();
    formData.append("consent", "true");
    formData.append("challengeId", challengeId);
    frames.forEach((frame, index) => {
      formData.append("frames", frame, `face-punch-${index + 1}.jpg`);
    });
    if (location) {
      formData.append("location", JSON.stringify(location));
      formData.append("locationConsent", "true");
    }
    return (await api.post("/api/attendance/face-punch", formData)).data
      .data as AttendanceRecord;
  },
  punchWithSelfie: async (
    selfie: Blob,
    location?: GeoLocation,
  ): Promise<AttendanceRecord> => {
    const formData = new FormData();
    formData.append("selfie", selfie, "attendance-selfie.jpg");
    if (location) {
      formData.append("location", JSON.stringify(location));
      formData.append("locationConsent", "true");
    }
    return (await api.post("/api/attendance/selfie-punch", formData)).data
      .data as AttendanceRecord;
  },
  reviewSelfie: async (
    id: string,
    punchSide: "punchIn" | "punchOut",
  ): Promise<AttendanceRecord> =>
    (
      await api.patch(`/api/attendance/${id}/selfie-review`, {
        punchSide,
      })
    ).data.data as AttendanceRecord,
  createFaceChallenge: async (): Promise<FaceAttendanceChallenge> => {
    return (await api.post("/api/attendance/face-challenge")).data
      .data as FaceAttendanceChallenge;
  },
  getFaceCameraGuidance: async (
    challengeId: string,
    frame: Blob,
  ): Promise<FaceCameraGuidance> => {
    const formData = new FormData();
    formData.append("consent", "true");
    formData.append("challengeId", challengeId);
    formData.append("frame", frame, "face-guidance.jpg");
    const response = await api.post(
      "/api/attendance/face-guidance",
      formData,
    );
    const guidance = response.data?.data;
    if (
      typeof guidance?.ready !== "boolean" ||
      typeof guidance?.message !== "string"
    ) {
      throw new Error("The face guidance response was invalid. Try again.");
    }
    return guidance as FaceCameraGuidance;
  },
  getLocationTrackingStatus:
    async (): Promise<AttendanceLocationTrackingStatus> => {
      return (await api.get("/api/attendance/location-status")).data.data as
        AttendanceLocationTrackingStatus;
    },
  getLocationHistory: async (
    employeeId: string,
    date: string,
  ): Promise<AttendanceLocationHistory> => {
    const data = (
      await api.get("/api/attendance/location-history", {
        params: { employeeId, date },
      })
    ).data?.data;
    if (
      !data?.employee ||
      data.date !== date ||
      (data.attendance !== null &&
        !Array.isArray(data.attendance?.routePoints))
    ) {
      throw new Error("The attendance location history response was invalid.");
    }
    return data as AttendanceLocationHistory;
  },
  getKioskStatus: async (): Promise<AttendanceKioskStatus> => {
    const data = (await api.get("/api/attendance/kiosk/status")).data?.data;
    if (
      typeof data?.attendanceLocked !== "boolean" ||
      (data.nonWorkingDay !== null &&
        data.nonWorkingDay?.type !== "SUNDAY" &&
        data.nonWorkingDay?.type !== "HOLIDAY")
    ) {
      throw new Error("The attendance kiosk status response was invalid.");
    }
    return data as AttendanceKioskStatus;
  },
  createKioskFaceChallenge: async (): Promise<FaceAttendanceChallenge> => {
    return (
      await api.post("/api/attendance/kiosk/face-challenge")
    ).data.data as FaceAttendanceChallenge;
  },
  punchWithKioskFace: async (
    challengeId: string,
    frames: Blob[],
    locationConsent: boolean,
    location: GeoLocation,
  ): Promise<KioskFacePunchResult> => {
    const formData = new FormData();
    formData.append("consent", "true");
    formData.append("locationConsent", String(locationConsent));
    formData.append("challengeId", challengeId);
    frames.forEach((frame, index) => {
      formData.append("frames", frame, `kiosk-face-${index + 1}.jpg`);
    });
    formData.append("location", JSON.stringify(location));
    const data = (await api.post("/api/attendance/kiosk/face-punch", formData))
      .data?.data;
    if (
      typeof data?.employee?.name !== "string" ||
      typeof data?.employee?.employeeCode !== "string" ||
      (data.action !== "PUNCH_IN" && data.action !== "PUNCH_OUT") ||
      typeof data.punchedAt !== "string"
    ) {
      throw new Error("The face attendance kiosk response was invalid.");
    }
    return data as KioskFacePunchResult;
  },
  setLocationTrackingConsent: async (consent: boolean): Promise<void> => {
    await api.post("/api/attendance/location-consent", { consent });
  },
  recordLocationUpdate: async (
    location: GeoLocation,
    capturedAt?: string,
  ): Promise<void> => {
    await api.post("/api/attendance/location-update", {
      location,
      capturedAt,
    });
  },
  getSummary: async (
    date?: string,
    branchId?: string,
  ): Promise<AttendanceSummary> => {
    const payload = (
      await api.get("/api/attendance/summary", { params: { date, branchId } })
    ).data.data;
    return (payload ?? {}) as AttendanceSummary;
  },
};
