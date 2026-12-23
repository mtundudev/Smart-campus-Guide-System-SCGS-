from pydantic import BaseModel, ConfigDict

from app.schemas.location import LocationResponse


class MapResponse(LocationResponse):
    model_config = ConfigDict(from_attributes=True)


class NearestLocationResponse(BaseModel):
    location: LocationResponse
    distance_meters: float
    estimated_walk_time_seconds: int

    model_config = ConfigDict(from_attributes=True)
