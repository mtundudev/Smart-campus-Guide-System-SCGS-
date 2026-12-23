from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from typing import Optional

from app.schemas.location import LocationResponse


class RouteCreate(BaseModel):
    start_location_id: int
    end_location_id: int
    distance: float = Field(gt=0)
    estimated_time: int = Field(gt=0)


class RouteUpdate(BaseModel):
    start_location_id: Optional[int] = None
    end_location_id: Optional[int] = None
    distance: Optional[float] = Field(default=None, gt=0)
    estimated_time: Optional[int] = Field(default=None, gt=0)


class RouteResponse(BaseModel):
    id: int
    start_location_id: int
    end_location_id: int
    distance: float
    estimated_time: int
    created_at: datetime
    updated_at: datetime
    start_location: Optional[LocationResponse] = None
    end_location: Optional[LocationResponse] = None

    model_config = ConfigDict(from_attributes=True)


class RouteStep(BaseModel):
    route_id: int
    from_location_id: int
    to_location_id: int
    from_name: str
    to_name: str
    distance: float
    estimated_time: int


class NavigationResponse(BaseModel):
    start_location_id: int
    end_location_id: int
    start_name: str | None = None
    end_name: str | None = None
    steps: list[RouteStep]
    total_distance: float
    total_estimated_time: int
