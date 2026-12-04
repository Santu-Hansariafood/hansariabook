import { api } from "./api";
import type { SalaryStructure } from "../types";
import type { EmployeeSalaryInput } from "./employeeService";

export const salaryStructureService = {
  getForEmployee: async (
    employeeId: string,
  ): Promise<SalaryStructure | null> => {
    const payload = (
      await api.get("/api/salary-structures", {
        params: { page: 1, limit: 100, employeeId },
      })
    ).data.data;
    if (!Array.isArray(payload?.items)) return null;
    return (
      (payload.items as SalaryStructure[]).find((item) => item.isActive) ?? null
    );
  },
  saveForEmployee: async (
    employeeId: string,
    existingId: string | null,
    data: EmployeeSalaryInput,
  ): Promise<SalaryStructure> => {
    const response = existingId
      ? await api.put(`/api/salary-structures/${existingId}`, data)
      : await api.post("/api/salary-structures", { employeeId, ...data });
    return response.data.data as SalaryStructure;
  },
  getMine: async (): Promise<SalaryStructure | null> => {
    const payload = (
      await api.get("/api/salary-structures", { params: { page: 1, limit: 1 } })
    ).data.data;
    return Array.isArray(payload?.items)
      ? ((payload.items[0] as SalaryStructure | undefined) ?? null)
      : null;
  },
};
