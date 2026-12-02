import { api } from "./api";
import type { LeaveRequest, PaginatedResult } from "../types";

interface CreateLeaveRequestPayload {
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  reason?: string;
  attachmentUrl?: string;
}

export interface LeaveTypeOption {
  _id: string;
  name: string;
  code: string;
  isActive: boolean;
  defaultDaysPerYear?: number;
  carryForwardEnabled?: boolean;
  maxCarryForwardDays?: number;
}

export const leaveService = {
  getTypes: async (): Promise<LeaveTypeOption[]> => {
    const payload = (
      await api.get("/api/leave-types", { params: { page: 1, limit: 100 } })
    ).data.data;
    return Array.isArray(payload?.items) ? payload.items : [];
  },
  createType: async (data: {
    name: string;
    code: string;
    defaultDaysPerYear: number;
    carryForwardEnabled?: boolean;
    maxCarryForwardDays?: number;
  }): Promise<LeaveTypeOption> => {
    return (await api.post("/api/leave-types", data)).data
      .data as LeaveTypeOption;
  },
  updateType: async (
    id: string,
    data: {
      carryForwardEnabled: boolean;
      maxCarryForwardDays: number;
    },
  ): Promise<LeaveTypeOption> => {
    return (await api.put(`/api/leave-types/${id}`, data)).data
      .data as LeaveTypeOption;
  },
  getAll: async (
    page = 1,
    limit = 20,
    status?: string,
  ): Promise<PaginatedResult<LeaveRequest>> => {
    const payload = (
      await api.get("/api/leave-requests", { params: { page, limit, status } })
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
  getMyRequests: async (): Promise<LeaveRequest[]> => {
    const result = await leaveService.getAll(1, 50);
    return result.items;
  },
  getById: async (id: string): Promise<LeaveRequest> => {
    return (await api.get(`/api/leave-requests/${id}`)).data
      .data as LeaveRequest;
  },
  create: async (data: CreateLeaveRequestPayload): Promise<LeaveRequest> => {
    return (await api.post("/api/leave-requests", data)).data
      .data as LeaveRequest;
  },
  update: async (
    id: string,
    data: CreateLeaveRequestPayload,
  ): Promise<LeaveRequest> => {
    return (await api.put(`/api/leave-requests/${id}`, data)).data
      .data as LeaveRequest;
  },
  approve: async (id: string): Promise<LeaveRequest> => {
    return (await api.patch(`/api/leave-requests/${id}/approve`)).data
      .data as LeaveRequest;
  },
  reject: async (id: string, remarks?: string): Promise<LeaveRequest> => {
    return (
      await api.patch(
        `/api/leave-requests/${id}/reject`,
        remarks ? { remarks } : undefined,
      )
    ).data.data as LeaveRequest;
  },
  delete: async (id: string): Promise<void> => {
    await api.delete(`/api/leave-requests/${id}`);
  },
};
