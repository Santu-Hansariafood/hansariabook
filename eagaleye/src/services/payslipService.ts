import { api } from "./api";
import type { Payslip, PaginatedResult } from "../types";

export const payslipService = {
  getAll: async (
    page = 1,
    limit = 20,
    month?: number,
    year?: number,
  ): Promise<PaginatedResult<Payslip>> => {
    const payload = (
      await api.get("/api/payslips", { params: { page, limit, month, year } })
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
  getById: async (id: string): Promise<Payslip> => {
    return (await api.get(`/api/payslips/${id}`)).data.data as Payslip;
  },
  downloadPdf: async (id: string) => {
    try {
      const response = await api.get(`/api/payslips/${id}/pdf`, {
        responseType: "blob",
      });
      const disposition = String(response.headers["content-disposition"] || "");
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `payslip-${id}.pdf`;
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      const blob = (error as { response?: { data?: Blob } }).response?.data;
      if (blob instanceof Blob) {
        const text = await blob.text();
        try {
          const parsed = JSON.parse(text) as { message?: string };
          throw new Error(parsed.message || "Unable to download payslip PDF");
        } catch (parseError) {
          if (parseError instanceof SyntaxError)
            throw new Error("Unable to download payslip PDF");
          throw parseError;
        }
      }
      throw error;
    }
  },
};
