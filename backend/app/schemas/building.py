from pydantic import BaseModel, ConfigDict, Field, field_validator
from datetime import datetime
from typing import Optional


def _upper(value):
    if isinstance(value, str):
        return value.strip().upper() or value
    return value


class BuildingCreate(BaseModel):
    building_name: str = Field(min_length=1, max_length=120)
    building_code: str = Field(min_length=1, max_length=20)
    description: str = Field(min_length=1, max_length=255)

    _normalize = field_validator("building_name", "building_code", mode="before")(_upper)


class BuildingUpdate(BaseModel):
    building_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    building_code: Optional[str] = Field(default=None, min_length=1, max_length=20)
    description: Optional[str] = Field(default=None, min_length=1, max_length=255)

    _normalize = field_validator("building_name", "building_code", mode="before")(_upper)


class BuildingResponse(BaseModel):
    id: int
    building_name: Optional[str]
    building_code: str
    description: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
