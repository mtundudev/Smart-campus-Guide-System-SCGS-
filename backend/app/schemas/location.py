from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime
from typing import Optional
from app.schemas.room import RoomResponse


class LocationCreate(BaseModel):
    room_id: int
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    is_accessible: bool = True
    indoor: bool = True


class LocationUpdate(BaseModel):
    room_id: Optional[int] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    is_accessible: Optional[bool] = None
    indoor: Optional[bool] = None


class LocationResponse(BaseModel):
    id: int
    room_id: int
    latitude: float
    longitude: float
    is_accessible: bool
    indoor: bool
    created_at: datetime
    updated_at: datetime
    room: Optional[RoomResponse] = None

    model_config = ConfigDict(from_attributes=True)
