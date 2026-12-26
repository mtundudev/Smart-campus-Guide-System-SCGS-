/** Shared API types mirroring the Compass backend (/api/v1) contracts. */

export type Role = "ADMIN" | "STAFF" | "STUDENT" | "VISITOR";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  is_super_admin: boolean;
  email_verified_at: string | null;
  profile_picture: string | null;
  created_at: string;
  updated_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export type RegisterRole = "STUDENT" | "STAFF" | "VISITOR";

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  role: RegisterRole;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface University {
  id: number;
  name: string;
  short_name: string;
  country: string;
  region: string | null;
  website: string | null;
  status: string;
}

export interface Campus {
  id: number;
  university_id: number;
  name: string;
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

export type MembershipRole = "CAMPUS_ADMIN" | "STUDENT" | "STAFF" | "VISITOR";
export type MembershipStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

export interface Membership {
  id: number;
  user_id: number;
  campus_id: number;
  role: MembershipRole;
  status: MembershipStatus;
  user_email: string | null;
  user_full_name: string | null;
}

export interface CampusBuilding {
  id: number;
  campus_id: number | null;
  building_name: string | null;
  building_code: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
}

export interface SearchItem {
  room_id: number;
  room_name: string;
  room_number: number;
  room_type: string;
  access_classification: string;
  building_id: number | null;
  building_name: string | null;
  building_code: string | null;
  floor_id: number | null;
  floor_name: string | null;
  floor_number: number | null;
  score: number;
}

export interface SearchResponse {
  items: SearchItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface FloorPlan {
  id: number;
  floor_id: number;
  file_type: string;
  width_px: number;
  height_px: number;
  page_count: number | null;
  version: number;
}

export interface NavigationNode {
  id: number;
  floor_id: number;
  node_type: string;
  room_id: number | null;
  x: number;
  y: number;
  label: string | null;
}

export interface FloorRoom {
  id: number;
  floor_id: number | null;
  room_name: string;
  room_number: number;
  room_type: string;
  access_classification: string;
}

export interface NodeRef {
  node_id: number;
  floor_id: number;
  building_id: number;
  node_type: string;
  room_id: number | null;
  room_name: string | null;
  label: string | null;
  x: number;
  y: number;
}

export interface IndoorRouteStep {
  from_node_id: number;
  to_node_id: number;
  distance_m: number;
  is_accessible: boolean;
  requires_stairs: boolean;
}

export interface IndoorRoute {
  start: NodeRef;
  destination: NodeRef;
  node_path: number[];
  steps: IndoorRouteStep[];
  total_distance_m: number;
  estimated_time_seconds: number;
  accessible_only: boolean;
  requires_stairs: boolean;
}

export interface OutdoorRoute {
  provider: string;
  distance_m: number;
  duration_seconds: number;
  geometry: { type: string; coordinates: [number, number][] };
  destination_label: string;
  steps: { instruction?: string | null; distance_m?: number | null; duration_seconds?: number | null }[];
}
