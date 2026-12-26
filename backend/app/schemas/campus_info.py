"""Smart Campus Compass v1 campus-information schemas (Phase 4)."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.room import AccessClassification


class BuildingCreate(BaseModel):
    building_name: Optional[str] = Field(default=None, max_length=255)
    building_code: str = Field(min_length=1, max_length=64)
    description: str = Field(min_length=1, max_length=255)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class BuildingUpdate(BaseModel):
    building_name: Optional[str] = Field(default=None, max_length=255)
    building_code: Optional[str] = Field(default=None, min_length=1, max_length=64)
    description: Optional[str] = Field(default=None, min_length=1, max_length=255)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class BuildingResponse(BaseModel):
    id: int
    campus_id: Optional[int] = None
    building_name: Optional[str] = None
    building_code: str
    description: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FloorCreate(BaseModel):
    floor_name: str = Field(min_length=1, max_length=128)
    floor_number: Optional[int] = None


class FloorUpdate(BaseModel):
    floor_name: Optional[str] = Field(default=None, min_length=1, max_length=128)
    floor_number: Optional[int] = None


class FloorResponse(BaseModel):
    id: int
    building_id: int
    floor_name: str
    floor_number: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RoomCreate(BaseModel):
    room_name: str = Field(min_length=1, max_length=255)
    room_number: int
    room_type: str = Field(min_length=1, max_length=128)
    capacity: Optional[int] = Field(default=None, ge=0)
    description: Optional[str] = None
    # Required at creation: the campus admin explicitly classifies every
    # location (Spec §8). No silent defaulting of new rooms to PUBLIC.
    access_classification: AccessClassification
    plan_x: Optional[float] = Field(default=None, ge=0, le=1)
    plan_y: Optional[float] = Field(default=None, ge=0, le=1)


class RoomUpdate(BaseModel):
    room_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    room_number: Optional[int] = None
    room_type: Optional[str] = Field(default=None, min_length=1, max_length=128)
    capacity: Optional[int] = Field(default=None, ge=0)
    description: Optional[str] = None
    access_classification: Optional[AccessClassification] = None
    plan_x: Optional[float] = Field(default=None, ge=0, le=1)
    plan_y: Optional[float] = Field(default=None, ge=0, le=1)


class RoomResponse(BaseModel):
    id: int
    floor_id: Optional[int] = None
    room_name: str
    room_number: int
    room_type: str
    capacity: Optional[int] = None
    description: Optional[str] = None
    access_classification: AccessClassification
    plan_x: Optional[float] = None
    plan_y: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
