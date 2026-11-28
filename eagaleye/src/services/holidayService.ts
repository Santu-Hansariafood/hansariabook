import { api } from "./api";
import type { Holiday, HolidaySummary, OfficePolicy } from "../types";

export const holidayService = {
  getSummary: async (): Promise<HolidaySummary> => {
    return (await api.get("/api/holidays/summary")).data.data as HolidaySummary;
  },
  getAll: async (): Promise<Holiday[]> => {
    const data = (await api.get("/api/holidays")).data.data;
    return Array.isArray(data?.items) ? (data.items as Holiday[]) : [];
  },
  create: async (holiday: Pick<Holiday, "name" | "date">): Promise<Holiday> => {
    return (await api.post("/api/holidays", holiday)).data.data as Holiday;
  },
  update: async (
    id: string,
    holiday: Pick<Holiday, "name" | "date">,
  ): Promise<Holiday> => {
    return (await api.put(`/api/holidays/${id}`, holiday)).data.data as Holiday;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/api/holidays/${id}`);
  },
};

export const officePolicyService = {
  get: async (): Promise<{
    policy: OfficePolicy | null;
    emailConfigured: boolean;
  }> => {
    const data = (await api.get("/api/office-policy")).data.data;
    return {
      policy: (data?.policy ?? null) as OfficePolicy | null,
      emailConfigured: data?.emailConfigured === true,
    };
  },
  save: async (
    formData: FormData,
  ): Promise<{
    policy: OfficePolicy;
    queued: number;
    message: string;
    emailConfigured: boolean;
  }> => {
    const response = await api.put("/api/office-policy", formData);
    return {
      ...response.data.data,
      message: response.data.message,
    } as {
      policy: OfficePolicy;
      queued: number;
      message: string;
      emailConfigured: boolean;
    };
  },
};
