import { api } from "./api";
import type { LeaveBalance, PaginatedResult } from "../types";

export const leaveBalanceService = {
  getAll: async (
    page = 1,
    limit = 50,
  ): Promise<PaginatedResult<LeaveBalance>> => {
    const payload = (
      await api.get("/api/leave-balances", { params: { page, limit } })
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
};
