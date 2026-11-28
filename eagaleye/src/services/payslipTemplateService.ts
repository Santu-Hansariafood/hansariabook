import { api } from "./api";
import type { PayslipTemplate } from "../types";

export const defaultPayslipTemplate: PayslipTemplate = {
  companyName: "Hansaria Book",
  companyTagline: "Attendance Management",
  companyAddress: "",
  companyEmail: "",
  companyPhone: "",
  logoUrl: "/logo/hansariabook.png",
  accentColor: "#06b6d4",
  headerColor: "#183752",
  documentTitle: "Salary Statement",
  footerNote: "",
  currency: "INR",
  showAttendance: true,
  showEmployeeCode: true,
};

export const payslipTemplateService = {
  get: async (): Promise<PayslipTemplate> => {
    const data = (await api.get("/api/payslip-template")).data.data;
    return {
      ...defaultPayslipTemplate,
      ...data,
      logoUrl: data?.logoUrl || defaultPayslipTemplate.logoUrl,
    };
  },
  save: async (template: PayslipTemplate): Promise<PayslipTemplate> => {
    const data = (await api.put("/api/payslip-template", template)).data.data;
    return {
      ...defaultPayslipTemplate,
      ...data,
      logoUrl: data?.logoUrl || defaultPayslipTemplate.logoUrl,
    };
  },
};
