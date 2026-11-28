import { api } from "./api";
import type { SalaryStructure } from "../types";

export const salaryStructureService = {
  getMine: async (): Promise<SalaryStructure | null> => {
    const payload = (
      await api.get("/api/salary-structures", { params: { page: 1, limit: 1 } })
    ).data.data;
    return Array.isArray(payload?.items)
      ? ((payload.items[0] as SalaryStructure | undefined) ?? null)
      : null;
  },
};
