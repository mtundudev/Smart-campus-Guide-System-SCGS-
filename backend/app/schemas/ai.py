from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.map import MapResponse
from app.schemas.route import NavigationResponse


class AIChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000, description="User question in Swahili or English")
    previous_interaction_id: Optional[str] = Field(
        default=None,
        max_length=256,
        description="Interaction ID from a previous /AI/chat response for multi-turn context",
    )
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    selected_location_id: Optional[int] = Field(default=None, ge=1)


class AIChatResponse(BaseModel):
    reply: str
    interaction_id: Optional[str] = None
    model: str
    suggested_locations: list[MapResponse] = Field(default_factory=list)
    route: Optional[NavigationResponse] = None
    tools_used: list[str] = Field(default_factory=list)


class AITranscribeResponse(BaseModel):
    text: str
    model: str
    vocabulary_count: int = 0


class AIStatusResponse(BaseModel):
    configured: bool
    model: str
    transcribe_model: str
