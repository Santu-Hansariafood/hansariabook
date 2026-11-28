import { api } from "./api";
import type { PaginatedResult } from "../types";

export type SupportIssueType = "COMPUTER_SYSTEM" | "PRINTER";
export type SupportTicketStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "CLOSED";

export interface SupportTicketEmployee {
  _id: string;
  name: string;
  employeeCode: string;
}

export interface SupportTicketAsset {
  _id: string;
  assetName: string;
  assetTag: string;
  category: string;
}

export interface SupportTicket {
  _id: string;
  employeeId: string | SupportTicketEmployee;
  issueType: SupportIssueType;
  title: string;
  description: string;
  assetId?: string | SupportTicketAsset | null;
  status: SupportTicketStatus;
  createdAt: string;
  updatedAt: string;
}

const pageSize = 20;

const readPage = (payload: unknown, page: number): PaginatedResult<SupportTicket> => {
  const data =
    typeof payload === "object" && payload !== null
      ? (payload as Record<string, unknown>)
      : {};
  const pagination =
    typeof data.pagination === "object" && data.pagination !== null
      ? (data.pagination as Record<string, unknown>)
      : {};
  return {
    items: Array.isArray(data.items) ? (data.items as SupportTicket[]) : [],
    pagination: {
      total: typeof pagination.total === "number" ? pagination.total : 0,
      page: typeof pagination.page === "number" ? pagination.page : page,
      limit:
        typeof pagination.limit === "number" ? pagination.limit : pageSize,
      totalPages:
        typeof pagination.totalPages === "number" ? pagination.totalPages : 0,
    },
  };
};

export const supportTicketService = {
  list: async (page = 1): Promise<PaginatedResult<SupportTicket>> => {
    const response = await api.get("/api/support-tickets", {
      params: { page, limit: pageSize },
    });
    return readPage(response.data.data, page);
  },
  create: async (input: {
    issueType: SupportIssueType;
    title: string;
    description: string;
    assetId?: string;
  }): Promise<void> => {
    await api.post("/api/support-tickets", input);
  },
  updateStatus: async (
    id: string,
    status: SupportTicketStatus,
  ): Promise<void> => {
    await api.patch(`/api/support-tickets/${id}/status`, { status });
  },
};
