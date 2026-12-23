export type BuildingCategory =
  | "all"
  | "madarasa"
  | "ofisi"
  | "maabara"
  | "maktaba"
  | "hostel"
  | "chakula"
  | "atm"
  | "michezo"
  | "huduma";

export type TravelMode = "walk" | "bike" | "drive";

export type ScreenMode = "home" | "search" | "route" | "navigate" | "details";

export interface FloorDetail {
  name: string;
  description: string;
  rooms?: string[];
}

export interface Building {
  id: string;
  backendId?: number;
  name: string;
  shortCode: string;
  category: Exclude<BuildingCategory, "all">;
  coords: [number, number]; // [lat, lng]
  description: string;
  floors?: string[];
  floorDetails?: FloorDetail[];
  hours?: string;
  amenities?: ("wifi" | "accessible" | "restrooms" | "parking")[];
  image: string;
  buildingName?: string;
  floorName?: string;
  roomType?: string;
  indoor?: boolean;
  accessible?: boolean;
}

export interface RouteStep {
  route_id: number;
  from_location_id: number;
  to_location_id: number;
  from_name: string;
  to_name: string;
  distance: number;
  estimated_time: number;
}

export interface NavigationResponse {
  start_location_id: number;
  end_location_id: number;
  start_name?: string | null;
  end_name?: string | null;
  steps: RouteStep[];
  total_distance: number;
  total_estimated_time: number;
}

export interface MapLocationPayload {
  id: number;
  latitude: number;
  longitude: number;
  indoor: boolean;
  is_accessible: boolean;
  room?: {
    id: number;
    room_name: string;
    room_type: string;
    floor?: {
      id: number;
      floor_name: string;
      building?: {
        id: number;
        building_name?: string | null;
        building_code: string;
        description?: string;
      };
    };
  };
}

export interface AIStatusResponse {
  configured: boolean;
  model: string;
  transcribe_model: string;
}

export interface AIChatRequest {
  message: string;
  previous_interaction_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  selected_location_id?: number | null;
}

export interface AIChatResponse {
  reply: string;
  interaction_id?: string | null;
  model: string;
  suggested_locations: MapLocationPayload[];
  route?: NavigationResponse | null;
  tools_used: string[];
}

export interface AITranscribeResponse {
  text: string;
  model: string;
  vocabulary_count: number;
}
