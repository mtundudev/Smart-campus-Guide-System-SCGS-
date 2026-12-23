from pydantic import BaseModel, ConfigDict, Field, field_validator
from datetime import datetime
from typing import Optional
from app.schemas.building import _upper
from app.schemas.floor import FloorResponse


class RoomCreate(BaseModel):
    room_name: str = Field(min_length=1, max_length=80)
    room_number: int
    room_type: str = Field(min_length=1, max_length=80)
    capacity: Optional[int] = Field(default=None, ge=0)
    floor_id: Optional[int] = None

    _normalize = field_validator("room_name", "room_type", mode="before")(_upper)


class RoomUpdate(BaseModel):
    room_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    room_number: Optional[int] = None
    room_type: Optional[str] = Field(default=None, min_length=1, max_length=80)
    capacity: Optional[int] = Field(default=None, ge=0)
    floor_id: Optional[int] = None

    _normalize = field_validator("room_name", "room_type", mode="before")(_upper)


class RoomResponse(BaseModel):
    id: int
    room_name: str
    room_number: int
    room_type: str
    capacity: Optional[int]
    floor_id: Optional[int]
    created_at: datetime
    updated_at: datetime
    floor: Optional[FloorResponse] = None

    model_config = ConfigDict(from_attributes=True)
