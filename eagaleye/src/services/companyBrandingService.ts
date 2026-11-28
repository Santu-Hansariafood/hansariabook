import { z } from "zod";
import { api } from "./api";

const companyBrandingSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  tagline: z.string(),
  address: z.string(),
  email: z.string(),
  phone: z.string(),
  logoUrl: z.string(),
});

const companyBrandingResponseSchema = z.object({
  success: z.literal(true),
  data: companyBrandingSchema,
});

export type CompanyBranding = z.infer<typeof companyBrandingSchema>;

export const companyBrandingService = {
  get: async (): Promise<CompanyBranding> => {
    const response = await api.get("/api/company/branding");
    return companyBrandingResponseSchema.parse(response.data).data;
  },
  save: async (form: FormData): Promise<CompanyBranding> => {
    const response = await api.put("/api/company/branding", form);
    return companyBrandingResponseSchema.parse(response.data).data;
  },
};
