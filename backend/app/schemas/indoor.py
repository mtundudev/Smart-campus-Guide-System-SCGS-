"""Smart Campus Compass v1 indoor-navigation schemas (Phase 6)."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.floor_plan import NavigationNodeType
from app.models.qr_checkpoint import QRCheckpointStatus


class QRCheckpointResponse(BaseModel):
    id: int
    node_id: int
    status: QRCheckpointStatus
    last_scanned_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class QRTokenResponse(QRCheckpointResponse):
    """Returned only on create/regenerate: the raw token to encode as QR."""

    qr_payload: str


class QRResolveRequest(BaseModel):
    token: str = Field(min_length=1)


class NodeRef(BaseModel):
    node_id: int
    floor_id: int
    building_id: int
    node_type: NavigationNodeType
    room_id: Optional[int] = None
    room_name: Optional[str] = None
    label: Optional[str] = None
    x: float
    y: float


class QRResolveResponse(BaseModel):
    checkpoint_id: int
    node: NodeRef


class IndoorRouteRequest(BaseModel):
    # Exactly one start source (enforced in the service).
    from_node_id: Optional[int] = None
    from_qr_token: Optional[str] = None
    from_room_id: Optional[int] = None
    # Exactly one destination source (enforced in the service).
    to_room_id: Optional[int] = None
    to_node_id: Optional[int] = None
    accessible_only: bool = False


class RouteStep(BaseModel):
    from_node_id: int
    to_node_id: int
    distance_m: float
    is_accessible: bool
    requires_stairs: bool


class IndoorRouteResponse(BaseModel):
    start: NodeRef
    destination: NodeRef
    node_path: list[int]
    steps: list[RouteStep]
    total_distance_m: float
    estimated_time_seconds: int
    accessible_only: bool
    requires_stairs: bool
