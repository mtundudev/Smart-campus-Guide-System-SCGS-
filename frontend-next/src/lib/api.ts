import type {
  AIChatRequest,
  AIChatResponse,
  AIStatusResponse,
  AITranscribeResponse,
  Building,
  BuildingCategory,
  MapLocationPayload,
  NavigationResponse,
  TravelMode,
} from "@/types/campus";
import { MUST_BUILDINGS } from "@/data/buildings";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");

export type Role = "ADMIN" | "STAFF" | "STUDENT" | "VISITOR";
export type User = {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  profile_picture?: string | null;
};
export type TokenResponse = { access_token: string; token_type: string };

export type BackendBuilding = { id: number; building_name: string; building_code: string; description: string; created_at: string; updated_at: string };
export type BackendFloor = { id: number; building_id: number; floor_number: number; floor_name: string; created_at: string; updated_at: string; building?: BackendBuilding };
export type BackendRoom = { id: number; room_name: string; room_number: number; room_type: string; capacity: number; floor_id?: number | null; created_at: string; updated_at: string; floor?: BackendFloor | null };
export type BackendLocation = { id: number; room_id: number; latitude: number; longitude: number; is_accessible: boolean; indoor: boolean; created_at: string; updated_at: string; room?: BackendRoom | null };
export type BackendRoute = { id: number; start_location_id: number; end_location_id: number; distance: number; estimated_time: number; created_at: string; updated_at: string; start_location?: BackendLocation | null; end_location?: BackendLocation | null };

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("msnap_token");
}
export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("msnap_token", token);
  else localStorage.removeItem("msnap_token");
}
export function getStoredToken() { return getToken(); }

async function request<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (auth) {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers, cache: "no-store" });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const detail = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return data as T;
}

async function getJson<T>(path: string): Promise<T> { return request<T>(path); }
async function authJson<T>(path: string, init: RequestInit = {}): Promise<T> { return request<T>(path, init, true); }

function guessCategory(roomType?: string, name?: string): Exclude<BuildingCategory, "all"> {
  const text = `${roomType || ""} ${name || ""}`.toLowerCase();
  if (/(lab|maabara|computer|ict)/.test(text)) return "maabara";
  if (/(office|admin|ofisi|admission|finance|registry)/.test(text)) return "ofisi";
  if (/(library|maktaba)/.test(text)) return "maktaba";
  if (/(hostel|bungo|dorm)/.test(text)) return "hostel";
  if (/(cafe|canteen|chakula|cafeteria|mess)/.test(text)) return "chakula";
  if (/(atm|bank|crdb|nmb)/.test(text)) return "atm";
  if (/(sport|uwanja|pitch|gym|court|michezo)/.test(text)) return "michezo";
  if (/(clinic|health|hospital|dispensary|huduma)/.test(text)) return "huduma";
  return "madarasa";
}

export function mapLocationToBuilding(loc: MapLocationPayload): Building {
  const room = loc.room;
  const building = room?.floor?.building;
  const name = room?.room_name || building?.building_name || `Location ${loc.id}`;
  const category = guessCategory(room?.room_type, `${name} ${building?.building_name || ""}`);
  const amenities: ("wifi" | "accessible" | "restrooms" | "parking")[] = [];
  if (loc.indoor) amenities.push("wifi");
  if (loc.is_accessible) amenities.push("accessible");
  if (loc.indoor) amenities.push("restrooms");
  amenities.push("parking");
  return {
    id: `loc-${loc.id}`,
    backendId: loc.id,
    name,
    shortCode: building?.building_code || room?.room_type?.toUpperCase().slice(0, 8) || "MUST",
    category,
    coords: [loc.latitude, loc.longitude],
    description: building?.description || `${building?.building_name || "MUST campus"}${room?.floor?.floor_name ? ` - ${room.floor.floor_name}` : ""}`,
    floors: room?.floor?.floor_name ? [room.floor.floor_name] : undefined,
    floorDetails: room?.floor?.floor_name
      ? [{ name: room.floor.floor_name, description: `${room.room_name}${room.room_type ? ` · ${room.room_type}` : ""}`, rooms: [room.room_name] }]
      : undefined,
    hours: "Fungua 07:30 – 17:00",
    amenities,
    image: "/images/placeholder-building.svg",
    buildingName: building?.building_name || undefined,
    floorName: room?.floor?.floor_name,
    roomType: room?.room_type,
    indoor: loc.indoor,
    accessible: loc.is_accessible,
  };
}

export async function fetchBuildings(): Promise<{ buildings: Building[]; source: "api" | "fallback" }> {
  try {
    const locations = await getJson<MapLocationPayload[]>("/Map/location?limit=500");
    if (!Array.isArray(locations) || locations.length === 0) {
      return { buildings: MUST_BUILDINGS, source: "fallback" };
    }
    return { buildings: locations.map(mapLocationToBuilding), source: "api" };
  } catch {
    return { buildings: MUST_BUILDINGS, source: "fallback" };
  }
}

export async function fetchRouteFromGps(args: { latitude: number; longitude: number; endId: number; }): Promise<NavigationResponse> {
  const params = new URLSearchParams({ latitude: String(args.latitude), longitude: String(args.longitude), end_id: String(args.endId) });
  return getJson<NavigationResponse>(`/Map/route?${params.toString()}`);
}

export function formatMeters(meters: number): string {
  if (!Number.isFinite(meters)) return "-";
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min";
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}

export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function estimateEtaSeconds(distanceMeters: number, mode: TravelMode, walkBaselineSeconds?: number): number {
  if (mode === "walk" && walkBaselineSeconds && walkBaselineSeconds > 0) return walkBaselineSeconds;
  const speeds: Record<TravelMode, number> = { walk: 1.4, bike: 4.2, drive: 8.3 };
  return Math.max(30, Math.round(distanceMeters / speeds[mode]));
}

export function formatClockArrival(secondsFromNow: number): string {
  const d = new Date(Date.now() + Math.max(0, secondsFromNow) * 1000);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// Local persistence for Search History & Favorites
const RECENT_KEY = "msnap_recent_searches";
const FAV_KEY = "msnap_favorites";

export function getRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(term: string): string[] {
  if (typeof window === "undefined") return [];
  const cleaned = term.trim();
  if (!cleaned) return getRecentSearches();
  const next = [cleaned, ...getRecentSearches().filter((x) => x.toLowerCase() !== cleaned.toLowerCase())].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window !== "undefined") localStorage.removeItem(RECENT_KEY);
}

export function getFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavorite(id: string): string[] {
  if (typeof window === "undefined") return [];
  const current = getFavorites();
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  localStorage.setItem(FAV_KEY, JSON.stringify(next));
  return next;
}

// Auth
export async function login(email: string, password: string): Promise<TokenResponse> {
  const body = new URLSearchParams({ username: email, password });
  const res = await fetch(`${API_BASE}/Auth/login`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.detail) || "Login failed");
  return data as TokenResponse;
}
export async function register(payload: { full_name: string; email: string; password: string; role: "STUDENT" | "VISITOR" }) {
  return request<User>("/Auth/", { method: "POST", body: JSON.stringify(payload) });
}
export async function me(): Promise<User> { return authJson<User>("/Auth/me"); }
export async function updateMe(payload: { full_name?: string; email?: string }): Promise<User> { return authJson<User>("/User/me", { method: "PUT", body: JSON.stringify(payload) }); }
export async function changePassword(payload: { current_password: string; new_password: string }): Promise<User> { return authJson<User>("/User/password", { method: "PUT", body: JSON.stringify(payload) }); }

// Admin/User
export async function listUsers(): Promise<User[]> { return authJson<User[]>("/User/"); }
export async function deleteUser(id: number) { return authJson(`/User/${id}`, { method: "DELETE" }); }

// Buildings
export async function listBuildings(): Promise<BackendBuilding[]> { return getJson("/Building"); }
export async function createBuilding(payload: { building_name: string; building_code: string; description: string }) { return authJson<BackendBuilding>("/Building/create", { method: "POST", body: JSON.stringify(payload) }); }
export async function updateBuilding(id: number, payload: Partial<{ building_name: string; building_code: string; description: string }>) { return authJson<BackendBuilding>(`/Building/${id}`, { method: "PUT", body: JSON.stringify(payload) }); }
export async function deleteBuilding(id: number) { return authJson(`/Building/${id}`, { method: "DELETE" }); }

// Floors
export async function listFloors(): Promise<BackendFloor[]> { return getJson("/Floor"); }
export async function createFloor(payload: { floor_name: string; building_id: number }) { return authJson<BackendFloor>("/Floor/create", { method: "POST", body: JSON.stringify(payload) }); }
export async function updateFloor(id: number, payload: Partial<{ floor_name: string; floor_number: number; building_id: number }>) { return authJson<BackendFloor>(`/Floor/${id}`, { method: "PUT", body: JSON.stringify(payload) }); }
export async function deleteFloor(id: number) { return authJson(`/Floor/${id}`, { method: "DELETE" }); }

// Rooms
export async function listRooms(): Promise<BackendRoom[]> { return getJson("/Room"); }
export async function createRoom(payload: { room_name: string; room_number: number; room_type: string; capacity: number; floor_id?: number | null }) { return authJson<BackendRoom>("/Room/create", { method: "POST", body: JSON.stringify(payload) }); }
export async function updateRoom(id: number, payload: Partial<{ room_name: string; room_number: number; room_type: string; capacity: number; floor_id?: number | null }>) { return authJson<BackendRoom>(`/Room/${id}`, { method: "PUT", body: JSON.stringify(payload) }); }
export async function deleteRoom(id: number) { return authJson(`/Room/${id}`, { method: "DELETE" }); }

// Locations
export async function listLocations(): Promise<BackendLocation[]> { return getJson("/Location"); }
export async function createLocation(payload: { room_id: number; latitude: number; longitude: number; is_accessible: boolean; indoor: boolean }) { return authJson<BackendLocation>("/Location/create", { method: "POST", body: JSON.stringify(payload) }); }
export async function updateLocation(id: number, payload: Partial<{ room_id: number; latitude: number; longitude: number; is_accessible: boolean; indoor: boolean }>) { return authJson<BackendLocation>(`/Location/${id}`, { method: "PUT", body: JSON.stringify(payload) }); }
export async function deleteLocation(id: number) { return authJson(`/Location/${id}`, { method: "DELETE" }); }

// Routes
export async function listRoutes(): Promise<BackendRoute[]> { return getJson("/Route"); }
export async function createRoute(payload: { start_location_id: number; end_location_id: number; distance: number; estimated_time: number }) { return authJson<BackendRoute>("/Route/create", { method: "POST", body: JSON.stringify(payload) }); }
export async function updateRoute(id: number, payload: Partial<{ start_location_id: number; end_location_id: number; distance: number; estimated_time: number }>) { return authJson<BackendRoute>(`/Route/${id}`, { method: "PUT", body: JSON.stringify(payload) }); }
export async function deleteRoute(id: number) { return authJson(`/Route/${id}`, { method: "DELETE" }); }

// AI Campus Assistant (Gemini API)
export async function getAIStatus(): Promise<AIStatusResponse> {
  return getJson<AIStatusResponse>("/AI/status");
}
export async function sendAIChat(payload: AIChatRequest): Promise<AIChatResponse> {
  return request<AIChatResponse>("/AI/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export async function transcribeVoiceQuery(audioBlob: Blob, filename = "query.webm"): Promise<AITranscribeResponse> {
  const form = new FormData();
  form.append("file", audioBlob, filename);
  return request<AITranscribeResponse>("/AI/transcribe", {
    method: "POST",
    body: form,
  });
}
