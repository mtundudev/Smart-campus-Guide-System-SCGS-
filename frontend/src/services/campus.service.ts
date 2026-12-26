import { api, apiGet, apiPost } from "@/services/api";
import type { Campus, CampusBuilding, Membership, MembershipRole, University } from "@/types";

/** Universities / campuses / memberships API (backend /api/v1). */

export async function listUniversities(): Promise<University[]> {
  return apiGet<University[]>("/universities");
}

export async function listCampuses(universityId?: number): Promise<Campus[]> {
  const suffix = universityId ? `?university_id=${universityId}` : "";
  return apiGet<Campus[]>(`/campuses${suffix}`);
}

export async function listMyMemberships(): Promise<Membership[]> {
  return apiGet<Membership[]>("/users/me/memberships");
}

export async function requestMembership(campusId: number, role: Exclude<MembershipRole, "CAMPUS_ADMIN">): Promise<Membership> {
  return apiPost<Membership>(`/campuses/${campusId}/memberships/request`, { role });
}

export async function listBuildings(campusId: number): Promise<CampusBuilding[]> {
  return apiGet<CampusBuilding[]>(`/campuses/${campusId}/buildings`);
}

export interface CampusFloor {
  id: number;
  building_id: number;
  floor_name: string;
  floor_number: number | null;
}

export async function listFloors(campusId: number, buildingId: number): Promise<CampusFloor[]> {
  return apiGet<CampusFloor[]>(`/campuses/${campusId}/buildings/${buildingId}/floors`);
}

export interface BuildingPayload {
  building_name?: string;
  building_code: string;
  description: string;
  latitude?: number;
  longitude?: number;
}

export async function createBuilding(campusId: number, payload: BuildingPayload): Promise<CampusBuilding> {
  return apiPost<CampusBuilding>(`/campuses/${campusId}/buildings`, payload);
}

export async function createFloor(campusId: number, buildingId: number, payload: { floor_name: string; floor_number?: number }): Promise<CampusFloor> {
  return apiPost<CampusFloor>(`/campuses/${campusId}/buildings/${buildingId}/floors`, payload);
}

export interface RoomPayload {
  room_name: string;
  room_number: number;
  room_type: string;
  access_classification: string;
  capacity?: number;
  description?: string;
  plan_x?: number;
  plan_y?: number;
}

export async function createRoom(
  campusId: number,
  buildingId: number,
  floorId: number,
  payload: RoomPayload,
): Promise<import("@/types").FloorRoom> {
  return apiPost<import("@/types").FloorRoom>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/rooms`, payload);
}

export async function listCampusMemberships(campusId: number, statusFilter?: string): Promise<Membership[]> {
  const suffix = statusFilter ? `?status=${statusFilter}` : "";
  return apiGet<Membership[]>(`/campuses/${campusId}/memberships${suffix}`);
}

export async function updateMembership(
  campusId: number,
  membershipId: number,
  payload: { status?: string; role?: string },
): Promise<Membership> {
  const response = await api.patch<Membership>(`/campuses/${campusId}/memberships/${membershipId}`, payload);
  return response.data;
}

export async function createUniversity(payload: { name: string; short_name: string; country: string; region?: string; website?: string }): Promise<University> {
  return apiPost<University>("/universities", payload);
}

export async function createCampus(payload: { university_id: number; name: string; address?: string }): Promise<Campus> {
  return apiPost<Campus>("/campuses", payload);
}

export async function createCampusAdmin(payload: { campus_id: number; full_name: string; email: string; password: string }): Promise<Membership> {
  return apiPost<Membership>("/admin/campus-admins", payload);
}
