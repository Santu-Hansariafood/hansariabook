import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { authSessionResponseSchema } from "./authSchemas";
import type { AuthSessionData } from "./authSchemas";

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  authRetry?: boolean;
}

let refreshPromise: Promise<AuthSessionData> | null = null;
const apiBaseUrl = import.meta.env.PROD
  ? import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || ""
  : "";

const isAuthRoute = (url: string) =>
  [
    "/api/auth/login",
    "/api/auth/login-otp",
    "/api/auth/request-otp",
    "/api/auth/register",
    "/api/auth/refresh",
    "/api/auth/logout",
  ].some((route) => url.includes(route));

export const refreshAuthSession = () => {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/api/auth/refresh", {})
      .then((response) => {
        const { data } = authSessionResponseSchema.parse(response.data);
        localStorage.setItem("authToken", data.token);
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

const clearLocalSession = () => {
  localStorage.removeItem("authToken");
  localStorage.removeItem("auth_user");
  window.dispatchEvent(new Event("auth:expired"));
};

export const api = axios.create({
  baseURL: apiBaseUrl,
  timeout: 60000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("authToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.data instanceof FormData) delete config.headers["Content-Type"];
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryableRequestConfig | undefined;
    const url = config?.url || "";
    if (
      error.response?.status === 401 &&
      config &&
      !isAuthRoute(url) &&
      !config.authRetry
    ) {
      config.authRetry = true;
      try {
        const { token } = await refreshAuthSession();
        config.headers.Authorization = `Bearer ${token}`;
        return await api(config);
      } catch (refreshError) {
        const refreshStatus = (refreshError as AxiosError).response?.status;
        if (refreshStatus === 401 || refreshStatus === 403) {
          clearLocalSession();
          if (window.location.pathname !== "/login")
            window.location.href = "/login";
        }
        return Promise.reject(refreshError);
      }
    }
    if (error.response?.status === 401 && config?.authRetry) {
      clearLocalSession();
      if (window.location.pathname !== "/login")
        window.location.href = "/login";
    }
    return Promise.reject(error);
  },
);
