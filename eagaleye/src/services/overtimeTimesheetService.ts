import { api } from "./api";
import type {
  OvertimeTimesheet,
  OvertimeTimesheetEntry,
  PaginatedResult,
} from "../types";

export type OvertimeTimesheetEntryInput = Pick<
  OvertimeTimesheetEntry,
  "startTime" | "endTime" | "description"
>;

export const overtimeTimesheetService = {
  getMine: async (): Promise<OvertimeTimesheet[]> => {
    const items = (await api.get("/api/overtime-timesheets/mine")).data.data
      ?.items;
    return Array.isArray(items) ? (items as OvertimeTimesheet[]) : [];
  },
  submit: async (
    entries: OvertimeTimesheetEntryInput[],
  ): Promise<OvertimeTimesheet> =>
    (await api.post("/api/overtime-timesheets", { entries })).data
      .data as OvertimeTimesheet,
  getPending: async (
    page = 1,
    limit = 20,
  ): Promise<PaginatedResult<OvertimeTimesheet>> => {
    const payload = (
      await api.get("/api/overtime-timesheets/pending", {
        params: { page, limit },
      })
    ).data.data;
    const pagination = payload?.pagination;
    return {
      items: Array.isArray(payload?.items)
        ? (payload.items as OvertimeTimesheet[])
        : [],
      pagination: {
        total: pagination?.total ?? 0,
        page: pagination?.page ?? page,
        limit: pagination?.limit ?? limit,
        totalPages: pagination?.totalPages ?? pagination?.pages ?? 0,
      },
    };
  },
  review: async (
    id: string,
    status: "APPROVED" | "REJECTED",
  ): Promise<OvertimeTimesheet> =>
    (await api.patch(`/api/overtime-timesheets/${id}/review`, { status })).data
      .data as OvertimeTimesheet,
};
