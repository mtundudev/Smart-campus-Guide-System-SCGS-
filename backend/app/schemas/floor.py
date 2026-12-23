from pydantic import BaseModel, ConfigDict, Field, field_validator
from datetime import datetime
from typing import Optional
from app.schemas.building import BuildingResponse, _upper


class FloorCreate(BaseModel):
    floor_name: str = Field(min_length=1, max_length=80)
    building_id: int

    _normalize = field_validator("floor_name", mode="before")(_upper)


class FloorUpdate(BaseModel):
    floor_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    floor_number: Optional[int] = None
    building_id: Optional[int] = None

    _normalize = field_validator("floor_name", mode="before")(_upper)


class FloorResponse(BaseModel):
    id: int
    floor_name: str
    floor_number: Optional[int]
    building_id: int
    created_at: datetime
    updated_at: datetime
    building: Optional[BuildingResponse] = None

    model_config = ConfigDict(from_attributes=True)
