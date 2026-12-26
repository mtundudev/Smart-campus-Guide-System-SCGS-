import { api, API_ORIGIN } from "@/services/api";
import type { User } from "@/types";

/**
 * Profile endpoints. The backend exposes profile updates on the legacy
 * /User/* routes (v1 currently offers GET /auth/me only), so calls use
 * absolute origin URLs through the same authenticated Axios instance
 * (token injection + refresh + ApiError normalization still apply).
 */

export interface ProfileUpdatePayload {
  full_name?: string;
  email?: string;
}

export async function updateProfile(payload: ProfileUpdatePayload): Promise<User> {
  const response = await api.put<User>(`${API_ORIGIN}/User/me`, payload);
  return response.data;
}

export async function changePassword(payload: { current_password: string; new_password: string }): Promise<User> {
  const response = await api.put<User>(`${API_ORIGIN}/User/password`, payload);
  return response.data;
}

export async function uploadProfilePicture(file: File): Promise<{ message: string; path: string }> {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await api.post<{ message: string; path: string }>(`${API_ORIGIN}/User/me/upload_image`, form);
  return response.data;
}

export async function deleteMyAccount(): Promise<void> {
  await api.delete(`${API_ORIGIN}/User/me`);
}

export function profilePictureUrl(path: string | null): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${API_ORIGIN}${path}`;
}
