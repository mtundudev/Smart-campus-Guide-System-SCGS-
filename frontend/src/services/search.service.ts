import { apiGet } from "@/services/api";
import type { SearchResponse } from "@/types";

/** Smart search API (pre-authorized on the backend; anonymous sees PUBLIC only). */

export interface SearchParams {
  q: string;
  roomType?: string;
  buildingId?: number;
  limit?: number;
  offset?: number;
}

export async function searchRooms(campusId: number, params: SearchParams): Promise<SearchResponse> {
  const query = new URLSearchParams({ q: params.q });
  if (params.roomType) query.set("room_type", params.roomType);
  if (params.buildingId) query.set("building_id", String(params.buildingId));
  query.set("limit", String(params.limit ?? 20));
  query.set("offset", String(params.offset ?? 0));
  return apiGet<SearchResponse>(`/campuses/${campusId}/search?${query.toString()}`);
}
