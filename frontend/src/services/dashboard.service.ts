import { api, apiGet, apiPost } from "@/services/api";

/** Dashboard APIs: favorites, histories, admin aggregates (/api/v1). */

export interface Favorite {
  id: number;
  room_id: number;
  room_name: string | null;
  room_number: number | null;
  access_classification: string | null;
  building_name: string | null;
  building_code: string | null;
  created_at: string;
}

export interface SearchHistoryEntry {
  id: number;
  campus_id: number;
  query: string;
  created_at: string;
}

export interface NavigationHistoryEntry {
  id: number;
  campus_id: number;
  kind: string;
  detail: string | null;
  distance_m: number | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface CampusOverview {
  campus_id: number;
  buildings: number;
  floors: number;
  rooms: number;
  floor_plans: number;
  navigation_nodes: number;
  navigation_edges: number;
  qr_checkpoints: number;
  pending_memberships: number;
  memberships: number;
}

export interface PlatformStats {
  universities: number;
  campuses: number;
  users: number;
  memberships: number;
  buildings: number;
  rooms: number;
}

export async function listFavorites(): Promise<Favorite[]> {
  return apiGet<Favorite[]>("/users/me/favorites");
}

export async function addFavorite(roomId: number): Promise<Favorite> {
  return apiPost<Favorite>("/users/me/favorites", { room_id: roomId });
}

export async function removeFavorite(roomId: number): Promise<void> {
  await api.delete(`/users/me/favorites/${roomId}`);
}

export async function listSearchHistory(): Promise<SearchHistoryEntry[]> {
  return apiGet<SearchHistoryEntry[]>("/users/me/search-history");
}

export async function listNavigationHistory(): Promise<NavigationHistoryEntry[]> {
  return apiGet<NavigationHistoryEntry[]>("/users/me/navigation-history");
}

export async function getCampusOverview(campusId: number): Promise<CampusOverview> {
  return apiGet<CampusOverview>(`/campuses/${campusId}/admin/overview`);
}

export async function getPlatformStats(): Promise<PlatformStats> {
  return apiGet<PlatformStats>("/admin/stats");
}
