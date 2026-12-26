import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import i18n from "@/i18n";
import type { TokenPair } from "@/types";

const ACCESS_KEY = "scc_access_token";
const REFRESH_KEY = "scc_refresh_token";
const REMEMBER_KEY = "scc_remember";

/** Tokens live in localStorage ("remember me") or sessionStorage (this tab session only). */
export const tokenStore = {
  getAccess: (): string | null => localStorage.getItem(ACCESS_KEY) ?? sessionStorage.getItem(ACCESS_KEY),
  getRefresh: (): string | null => localStorage.getItem(REFRESH_KEY) ?? sessionStorage.getItem(REFRESH_KEY),
  set: (pair: TokenPair, remember = true): void => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    sessionStorage.removeItem(ACCESS_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
    const store = remember ? localStorage : sessionStorage;
    store.setItem(ACCESS_KEY, pair.access_token);
    store.setItem(REFRESH_KEY, pair.refresh_token);
    localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
  },
  clear: (): void => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    sessionStorage.removeItem(ACCESS_KEY);
    sessionStorage.removeItem(REFRESH_KEY);
  },
};

export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof AxiosError) {
    const data: unknown = error.response?.data;
    let detail = i18n.t("errors.requestFailed");
    if (data !== null && typeof data === "object" && "detail" in data) {
      const raw = (data as { detail: unknown }).detail;
      if (typeof raw === "string" && raw.trim()) detail = raw;
      else if (Array.isArray(raw)) detail = i18n.t("errors.checkFormFields");
    }
    if (!error.response) detail = i18n.t("errors.cannotReachServer");
    return new ApiError(detail, error.response?.status ?? null);
  }
  return new ApiError(error instanceof Error ? error.message : i18n.t("errors.unexpected"));
}

const baseURL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "");

/** Origin of the API (base URL without the /api/v1 suffix) — for legacy non-v1 endpoints and /static files. */
export const API_ORIGIN = baseURL.replace(/\/api\/v1$/, "");

export const api = axios.create({ baseURL });

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) return null;
  // Bare axios (no interceptors) to avoid recursion on this call.
  const response = await axios.post<TokenPair>(`${baseURL}/auth/refresh`, { refresh_token: refresh });
  tokenStore.set(response.data);
  return response.data.access_token;
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    const axiosError = error as AxiosError;
    const original = axiosError.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const isAuthCall = original?.url?.includes("/auth/") ?? false;
    if (axiosError.response?.status === 401 && original && !original._retried && !isAuthCall) {
      original._retried = true;
      try {
        refreshInFlight ??= refreshAccessToken().finally(() => {
          refreshInFlight = null;
        });
        const newToken = await refreshInFlight;
        if (newToken) {
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        }
      } catch {
        tokenStore.clear();
      }
    }
    throw toApiError(error);
  },
);

/** Typed GET helper returning response data. */
export async function apiGet<T>(url: string): Promise<T> {
  const response = await api.get<T>(url);
  return response.data;
}

/** Typed POST helper returning response data. */
export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.post<T>(url, body);
  return response.data;
}
