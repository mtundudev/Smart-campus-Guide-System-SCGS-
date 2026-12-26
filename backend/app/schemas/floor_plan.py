"""Smart Campus Compass v1 floor-plan / navigation-graph schemas (Phase 5)."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.floor_plan import FloorPlanFileType, NavigationNodeType


class FloorPlanResponse(BaseModel):
    id: int
    floor_id: int
    file_type: FloorPlanFileType
    width_px: int
    height_px: int
    page_count: Optional[int] = None
    version: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NavigationNodeCreate(BaseModel):
    node_type: NavigationNodeType
    room_id: Optional[int] = None
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    label: Optional[str] = Field(default=None, max_length=128)


class NavigationNodeUpdate(BaseModel):
    node_type: Optional[NavigationNodeType] = None
    room_id: Optional[int] = None
    x: Optional[float] = Field(default=None, ge=0, le=1)
    y: Optional[float] = Field(default=None, ge=0, le=1)
    label: Optional[str] = Field(default=None, max_length=128)


class NavigationNodeResponse(BaseModel):
    id: int
    floor_id: int
    node_type: NavigationNodeType
    room_id: Optional[int] = None
    x: float
    y: float
    label: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NavigationEdgeCreate(BaseModel):
    from_node_id: int
    to_node_id: int
    distance_m: float = Field(gt=0)
    is_accessible: bool = True
    is_bidirectional: bool = True
    requires_stairs: bool = False


class NavigationEdgeUpdate(BaseModel):
    distance_m: Optional[float] = Field(default=None, gt=0)
    is_accessible: Optional[bool] = None
    is_bidirectional: Optional[bool] = None
    requires_stairs: Optional[bool] = None


class NavigationEdgeResponse(BaseModel):
    id: int
    from_node_id: int
    to_node_id: int
    distance_m: float
    is_accessible: bool
    is_bidirectional: bool
    requires_stairs: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
