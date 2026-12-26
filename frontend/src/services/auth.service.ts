import { apiGet, apiPost, tokenStore } from "@/services/api";
import type { LoginPayload, RegisterPayload, TokenPair, User } from "@/types";

/** Auth API calls (backend is the source of truth). UI components never call axios directly. */

export async function login(payload: LoginPayload, remember = true): Promise<TokenPair> {
  const pair = await apiPost<TokenPair>("/auth/login", payload);
  tokenStore.set(pair, remember);
  return pair;
}

export async function register(payload: RegisterPayload): Promise<User> {
  return apiPost<User>("/auth/register", payload);
}

export async function fetchCurrentUser(): Promise<User> {
  return apiGet<User>("/auth/me");
}

export async function logout(): Promise<void> {
  const refresh = tokenStore.getRefresh();
  tokenStore.clear();
  if (refresh) {
    try {
      await apiPost("/auth/logout", { refresh_token: refresh });
    } catch {
      // Local session is already cleared; server-side revocation is best-effort here.
    }
  }
}

export async function requestPasswordReset(email: string): Promise<string> {
  const response = await apiPost<{ detail: string }>("/auth/forgot-password", { email });
  return response.detail;
}

export async function resetPassword(token: string, newPassword: string, confirmPassword: string): Promise<string> {
  const response = await apiPost<{ detail: string }>("/auth/reset-password", {
    token,
    new_password: newPassword,
    confirm_password: confirmPassword,
  });
  return response.detail;
}

export async function verifyEmail(token: string): Promise<string> {
  const response = await apiGet<{ detail: string }>(`/auth/verify-email?token=${encodeURIComponent(token)}`);
  return response.detail;
}

export async function resendVerification(): Promise<string> {
  const response = await apiPost<{ detail: string }>("/auth/verify-email/resend");
  return response.detail;
}
