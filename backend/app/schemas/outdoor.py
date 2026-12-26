"""Smart Campus Compass v1 outdoor-navigation schemas (Phase 7)."""

from typing import Optional

from pydantic import BaseModel, Field


class OutdoorRouteRequest(BaseModel):
    from_latitude: float = Field(ge=-90, le=90)
    from_longitude: float = Field(ge=-180, le=180)
    # Exactly one destination (enforced in the service).
    to_room_id: Optional[int] = None
    to_building_id: Optional[int] = None
    to_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    to_longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class RouteGeometry(BaseModel):
    type: str = "LineString"
    coordinates: list[list[float]]


class RouteStepInfo(BaseModel):
    instruction: Optional[str] = None
    distance_m: Optional[float] = None
    duration_seconds: Optional[float] = None


class OutdoorRouteResponse(BaseModel):
    provider: str
    distance_m: float
    duration_seconds: float
    geometry: RouteGeometry
    destination_label: str
    steps: list[RouteStepInfo] = []


class NearestBuildingResponse(BaseModel):
    building_id: int
    building_name: Optional[str] = None
    building_code: str
    latitude: float
    longitude: float
    distance_m: float
    estimated_walk_time_seconds: int
