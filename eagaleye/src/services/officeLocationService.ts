import { api } from "./api";
import type { OfficeLocation } from "../types";

export const officeLocationService = {
  get: async (): Promise<OfficeLocation | null> => {
    const data = (await api.get("/api/office-location")).data?.data;
    return data ? (data as OfficeLocation) : null;
  },
  save: async (coordinates: Pick<OfficeLocation, "lat" | "lng">) =>
    (await api.put("/api/office-location", coordinates)).data
      .data as OfficeLocation,
};
