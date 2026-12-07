import { api } from "./api";
import type { PaginatedResult } from "../types";

export interface AssetEmployee {
  _id: string;
  name: string;
  employeeCode: string;
  email?: string;
}

export interface AssetItem {
  _id: string;
  assetName: string;
  modelNumber?: string;
  companyName?: string;
  category: string;
  imeiNumber?: string;
  assetTag: string;
  status: "AVAILABLE" | "ASSIGNED" | "RETIRED";
  employeeId?: string | AssetEmployee;
  issuedAt?: string;
  emailSentAt?: string;
  emailLastError?: string;
}

export interface AssetEmailPreview {
  assetId: string;
  to: string;
  subject: string;
  text: string;
  emailSentAt?: string;
}

export interface AvailableAssetStock {
  assetKey: string;
  assetName: string;
  modelNumber?: string;
  companyName?: string;
  category: string;
  available: number;
  units: Array<{
    _id: string;
    assetTag: string;
    imeiNumber?: string;
  }>;
}

export interface AssetRequest {
  _id: string;
  employeeId: string | AssetEmployee;
  requestType: "NEW" | "REPLACEMENT";
  assetName: string;
  category?: string;
  existingAssetId?: string | Pick<AssetItem, "_id" | "assetName" | "assetTag">;
  assignedAssetId?: string | Pick<AssetItem, "_id" | "assetName" | "assetTag">;
  reason?: string;
  status: "PENDING" | "PROCESSING" | "APPROVED" | "REJECTED";
  reviewNote?: string;
  createdAt: string;
}

const readPage = <T>(payload: unknown, page: number, limit: number) => {
  const data =
    typeof payload === "object" && payload !== null
      ? (payload as Record<string, unknown>)
      : {};
  const pagination =
    typeof data.pagination === "object" && data.pagination !== null
      ? (data.pagination as Record<string, unknown>)
      : {};
  const items = data.items;
  return {
    items: Array.isArray(items) ? (items as T[]) : [],
    pagination: {
      total: typeof pagination.total === "number" ? pagination.total : 0,
      page: typeof pagination.page === "number" ? pagination.page : page,
      limit: typeof pagination.limit === "number" ? pagination.limit : limit,
      totalPages:
        typeof pagination.totalPages === "number"
          ? pagination.totalPages
          : typeof pagination.pages === "number"
            ? pagination.pages
            : 0,
    },
  };
};

const pageSize = 20;

export const assetService = {
  getStock: async (
    page = 1,
  ): Promise<PaginatedResult<AssetItem>> => {
    const data = (await api.get("/api/assets", {
      params: { page, limit: pageSize },
    })).data.data;
    return readPage<AssetItem>(data, page, pageSize);
  },
  getAvailableStock: async (): Promise<AvailableAssetStock[]> => {
    const data = (await api.get("/api/assets/stock/available")).data.data;
    return Array.isArray(data?.items)
      ? (data.items as AvailableAssetStock[])
      : [];
  },
  getCategories: async (): Promise<string[]> => {
    const data = (await api.get("/api/assets/categories")).data.data;
    return Array.isArray(data?.items)
      ? data.items.filter((item: unknown): item is string => typeof item === "string")
      : [];
  },
  getMyAssetsPage: async (
    page = 1,
  ): Promise<PaginatedResult<AssetItem>> => {
    const data = (await api.get("/api/assets/mine", {
      params: { page, limit: pageSize },
    })).data.data;
    return readPage<AssetItem>(data, page, pageSize);
  },
  getMyAssetsAllPages: async (): Promise<AssetItem[]> => {
    const firstPage = await assetService.getMyAssetsPage(1);
    const assets = [...firstPage.items];
    for (let page = 2; page <= firstPage.pagination.totalPages; page += 5) {
      const results = await Promise.all(
        Array.from(
          {
            length: Math.min(5, firstPage.pagination.totalPages - page + 1),
          },
          (_, index) => assetService.getMyAssetsPage(page + index),
        ),
      );
      assets.push(...results.flatMap((result) => result.items));
    }
    return assets;
  },
  getRequests: async (
    page = 1,
  ): Promise<PaginatedResult<AssetRequest>> => {
    const data = (await api.get("/api/assets/requests", {
      params: { page, limit: pageSize },
    })).data.data;
    return readPage<AssetRequest>(data, page, pageSize);
  },
  addStock: async (input: {
    assetName: string;
    modelNumber: string;
    companyName: string;
    category: string;
    quantity: number;
    imeiNumbers: string[];
  }): Promise<{ added: number }> => {
    return (await api.post("/api/assets/stock", input)).data.data as {
      added: number;
    };
  },
  updateStockItem: async (
    id: string,
    input: {
      assetName: string;
      modelNumber: string;
      companyName: string;
      category: string;
      imeiNumber: string;
    },
  ): Promise<AssetItem> => {
    return (await api.patch(`/api/assets/${id}`, input)).data.data as AssetItem;
  },
  deleteStockItem: async (id: string): Promise<void> => {
    await api.delete(`/api/assets/${id}`);
  },
  retireAssignedItem: async (id: string): Promise<void> => {
    await api.patch(`/api/assets/${id}/retire`);
  },
  getEmailPreview: async (id: string): Promise<AssetEmailPreview> => {
    return (await api.get(`/api/assets/${id}/email-preview`)).data.data
      .emailPreview as AssetEmailPreview;
  },
  assign: async (input: {
    assetId: string;
    employeeId: string;
  }): Promise<{
    asset: AssetItem;
    emailPreview: AssetEmailPreview;
    message: string;
  }> => {
    const response = await api.post("/api/assets/assign", input);
    return {
      ...response.data.data,
      message: response.data.message,
    } as {
      asset: AssetItem;
      emailPreview: AssetEmailPreview;
      message: string;
    };
  },
  resendEmail: async (id: string): Promise<void> => {
    await api.post(`/api/assets/${id}/email`);
  },
  request: async (input: {
    requestType: "NEW" | "REPLACEMENT";
    assetName: string;
    category: string;
    existingAssetId?: string;
    reason?: string;
  }): Promise<void> => {
    await api.post("/api/assets/requests", input);
  },
  review: async (
    id: string,
    decision: "APPROVE" | "REJECT",
  ): Promise<{ emailPreview?: AssetEmailPreview; message: string }> => {
    const response = await api.patch(`/api/assets/requests/${id}/review`, {
      decision,
    });
    return {
      ...response.data.data,
      message: response.data.message,
    } as { emailPreview?: AssetEmailPreview; message: string };
  },
};
