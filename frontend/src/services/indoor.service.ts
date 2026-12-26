import { api, apiGet, apiPost } from "@/services/api";
import type { FloorPlan, FloorRoom, IndoorRoute, NavigationNode, NodeRef } from "@/types";

/** Indoor navigation API: floor plans, nodes, rooms, QR resolution and routing. */

export async function listFloorPlans(campusId: number, buildingId: number, floorId: number): Promise<FloorPlan[]> {
  return apiGet<FloorPlan[]>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/floor-plans`);
}

/** Plan images require the Bearer token, so fetch as a blob and hand back an object URL. */
export async function fetchFloorPlanObjectUrl(campusId: number, buildingId: number, floorId: number, planId: number): Promise<string> {
  const response = await api.get<Blob>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/floor-plans/${planId}/image`, {
    responseType: "blob",
  });
  return URL.createObjectURL(response.data);
}

export async function listNodes(campusId: number, buildingId: number, floorId: number): Promise<NavigationNode[]> {
  return apiGet<NavigationNode[]>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/nodes`);
}

export async function listFloorRooms(campusId: number, buildingId: number, floorId: number): Promise<FloorRoom[]> {
  return apiGet<FloorRoom[]>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/rooms`);
}

export interface QrResolveResult {
  checkpoint_id: number;
  node: NodeRef;
}

export async function resolveQr(campusId: number, token: string): Promise<QrResolveResult> {
  return apiPost<QrResolveResult>(`/campuses/${campusId}/navigation/qr/resolve`, { token });
}

export interface IndoorRoutePayload {
  fromQrToken?: string;
  fromNodeId?: number;
  fromRoomId?: number;
  toRoomId: number;
  accessibleOnly?: boolean;
}

export async function uploadFloorPlan(campusId: number, buildingId: number, floorId: number, file: File): Promise<FloorPlan> {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await api.post<FloorPlan>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/floor-plans`, form);
  return response.data;
}

export interface QrCheckpoint {
  id: number;
  node_id: number;
  status: string;
  last_scanned_at: string | null;
}

export interface QrTokenResult extends QrCheckpoint {
  qr_payload: string;
}

export async function listQrCheckpoints(campusId: number, buildingId: number, floorId: number): Promise<QrCheckpoint[]> {
  return apiGet<QrCheckpoint[]>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/qr-checkpoints`);
}

export async function createQrCheckpoint(campusId: number, buildingId: number, floorId: number, nodeId: number): Promise<QrTokenResult> {
  return apiPost<QrTokenResult>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/nodes/${nodeId}/qr-checkpoints`);
}

export async function regenerateQrCheckpoint(campusId: number, buildingId: number, floorId: number, checkpointId: number): Promise<QrTokenResult> {
  return apiPost<QrTokenResult>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/qr-checkpoints/${checkpointId}/regenerate`);
}

export async function revokeQrCheckpoint(campusId: number, buildingId: number, floorId: number, checkpointId: number): Promise<QrCheckpoint> {
  return apiPost<QrCheckpoint>(`/campuses/${campusId}/buildings/${buildingId}/floors/${floorId}/qr-checkpoints/${checkpointId}/revoke`);
}

export async function calculateIndoorRoute(campusId: number, payload: IndoorRoutePayload): Promise<IndoorRoute> {
  return apiPost<IndoorRoute>(`/campuses/${campusId}/navigation/indoor-route`, {
    from_qr_token: payload.fromQrToken ?? null,
    from_node_id: payload.fromNodeId ?? null,
    from_room_id: payload.fromRoomId ?? null,
    to_room_id: payload.toRoomId,
    accessible_only: payload.accessibleOnly ?? false,
  });
}

export interface BuildingRoomWithFloor extends FloorRoom {
  floor_name: string | null;
}

/** All visible rooms across every floor of a building (destination pickers). */
export async function listBuildingRooms(campusId: number, buildingId: number): Promise<BuildingRoomWithFloor[]> {
  const { listFloors } = await import("@/services/campus.service");
  const floors = await listFloors(campusId, buildingId);
  const perFloor = await Promise.all(
    floors.map(async (floor) => {
      const rooms = await listFloorRooms(campusId, buildingId, floor.id);
      return rooms.map((room) => ({ ...room, floor_name: floor.floor_name }));
    }),
  );
  return perFloor.flat();
}
