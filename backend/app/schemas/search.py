"""Smart Campus Compass v1 search schemas (Phase 8)."""

from typing import Optional

from pydantic import BaseModel

from app.models.room import AccessClassification


class SearchItem(BaseModel):
    room_id: int
    room_name: str
    room_number: int
    room_type: str
    access_classification: AccessClassification
    building_id: Optional[int] = None
    building_name: Optional[str] = None
    building_code: Optional[str] = None
    floor_id: Optional[int] = None
    floor_name: Optional[str] = None
    floor_number: Optional[int] = None
    score: float


class SearchResponse(BaseModel):
    items: list[SearchItem]
    total: int
    limit: int
    offset: int


class Suggestion(BaseModel):
    room_id: int
    room_name: str
    building_name: Optional[str] = None
    building_code: Optional[str] = None


class SuggestionsResponse(BaseModel):
    suggestions: list[Suggestion]
