import { api } from "./api";

export interface PayrollImportInputRow {
  rowNumber: number;
  employeeCode: string;
  basicSalary: number | string;
  hra: number | string;
  conveyance: number | string;
  specialAllowance: number | string;
  pfDeduction: number | string;
  employerPfContribution?: number | string;
  esiDeduction: number | string;
  ptDeduction: number | string;
  presentDays: number | string;
  absentDays: number | string;
  leaveDays: number | string;
  lopDays: number | string;
  overtimeHours: number | string;
}

export interface PayrollImportEmployee {
  _id: string;
  name: string;
  employeeCode: string;
  email?: string;
}

export interface PayrollImportRow extends PayrollImportInputRow {
  employeeId: PayrollImportEmployee | string;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
  employerContributions?: { pf?: number };
}

export interface PayrollImportBatch {
  _id: string;
  month: number;
  year: number;
  sourceFileName: string;
  status: "PENDING_APPROVAL" | "APPROVING" | "APPROVED" | "REJECTED";
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  rows: PayrollImportRow[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  payrollRunId?: string;
}

export type PayrollImportSummary = Omit<PayrollImportBatch, "rows">;

export interface PayslipDeliverySummary {
  sent: number;
  failed: number;
  heldForDateOfBirth: number;
}

export const payrollImportService = {
  list: async (): Promise<PayrollImportSummary[]> => {
    const response = await api.get("/api/payroll-imports", {
      params: { page: 1, limit: 50 },
    });
    return response.data.data.items as PayrollImportSummary[];
  },
  get: async (id: string): Promise<PayrollImportBatch> => {
    return (await api.get(`/api/payroll-imports/${id}`)).data
      .data as PayrollImportBatch;
  },
  create: async (payload: {
    month: number;
    year: number;
    fileName: string;
    rows: PayrollImportInputRow[];
  }): Promise<PayrollImportBatch> => {
    return (await api.post("/api/payroll-imports", payload)).data
      .data as PayrollImportBatch;
  },
  approve: async (
    id: string,
  ): Promise<{
    batch: PayrollImportBatch;
    delivery: PayslipDeliverySummary;
  }> => {
    return (await api.patch(`/api/payroll-imports/${id}/approve`)).data
      .data as {
      batch: PayrollImportBatch;
      delivery: PayslipDeliverySummary;
    };
  },
  reject: async (id: string): Promise<PayrollImportBatch> => {
    return (await api.patch(`/api/payroll-imports/${id}/reject`)).data
      .data as PayrollImportBatch;
  },
};
