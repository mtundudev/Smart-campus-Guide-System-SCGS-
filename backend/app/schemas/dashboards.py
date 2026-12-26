"""Smart Campus Compass v1 dashboard/history schemas (Phase 9)."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.history import NavigationKind
from app.models.room import AccessClassification


class FavoriteCreate(BaseModel):
    room_id: int


class FavoriteResponse(BaseModel):
    id: int
    room_id: int
    room_name: Optional[str] = None
    room_number: Optional[int] = None
    access_classification: Optional[AccessClassification] = None
    building_name: Optional[str] = None
    building_code: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SearchHistoryResponse(BaseModel):
    id: int
    campus_id: int
    query: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NavigationHistoryResponse(BaseModel):
    id: int
    campus_id: int
    kind: NavigationKind
    detail: Optional[str] = None
    distance_m: Optional[float] = None
    duration_seconds: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CampusOverviewResponse(BaseModel):
    campus_id: int
    buildings: int
    floors: int
    rooms: int
    floor_plans: int
    navigation_nodes: int
    navigation_edges: int
    qr_checkpoints: int
    pending_memberships: int
    memberships: int


class PlatformStatsResponse(BaseModel):
    universities: int
    campuses: int
    users: int
    memberships: int
    buildings: int
    rooms: int


class MessageResponse(BaseModel):
    detail: str
