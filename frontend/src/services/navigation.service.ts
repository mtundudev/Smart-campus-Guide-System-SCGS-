import { apiPost } from "@/services/api";
import type { OutdoorRoute } from "@/types";

/** Outdoor navigation API (real provider routes; backend returns 503/404 honestly). */

export interface OutdoorRoutePayload {
  fromLatitude: number;
  fromLongitude: number;
  toBuildingId?: number;
  toRoomId?: number;
}

export async function calculateOutdoorRoute(campusId: number, payload: OutdoorRoutePayload): Promise<OutdoorRoute> {
  return apiPost<OutdoorRoute>(`/campuses/${campusId}/navigation/outdoor-route`, {
    from_latitude: payload.fromLatitude,
    from_longitude: payload.fromLongitude,
    to_building_id: payload.toBuildingId ?? null,
    to_room_id: payload.toRoomId ?? null,
  });
}
