import { api, refreshAuthSession } from "./api";
import {
  authOtpResponseSchema,
  authDemoCredentialsResponseSchema,
  authCompaniesResponseSchema,
  authSessionDataSchema,
  authUserResponseSchema,
} from "./authSchemas";
import type { AuthUser } from "../types";

interface LoginResponse {
  token: string;
  user: AuthUser;
}

export const authService = {
  requestOtp: async (email: string): Promise<{ message: string }> => {
    const response = await api.post("/api/auth/request-otp", { email });
    return authOtpResponseSchema.parse(response.data).data;
  },
  demoCredentials: async () => {
    const response = await api.get("/api/auth/demo-credentials");
    return authDemoCredentialsResponseSchema.parse(response.data).data;
  },
  loginWithOtp: async (email: string, otp: string): Promise<LoginResponse> => {
    const payload = (await api.post("/api/auth/login-otp", { email, otp })).data
      .data;
    return authSessionDataSchema.parse(payload);
  },
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const payload = (await api.post("/api/auth/login", { email, password }))
      .data.data;
    return authSessionDataSchema.parse(payload);
  },
  logout: async (): Promise<void> => {
    await api.post("/api/auth/logout");
  },
  refresh: async (): Promise<LoginResponse> => {
    return refreshAuthSession();
  },
  me: async (): Promise<AuthUser> => {
    const response = await api.get("/api/auth/me");
    return authUserResponseSchema.parse(response.data).data;
  },
  companies: async () => {
    const response = await api.get("/api/auth/companies");
    return authCompaniesResponseSchema.parse(response.data).data;
  },
  switchCompany: async (tenantId: string): Promise<LoginResponse> => {
    const response = await api.post("/api/auth/switch-company", { tenantId });
    return authSessionDataSchema.parse(response.data.data);
  },
};
