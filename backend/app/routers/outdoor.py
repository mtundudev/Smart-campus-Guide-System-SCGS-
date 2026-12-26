from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user_optional
from app.models.user import User
from app.schemas.outdoor import NearestBuildingResponse, OutdoorRouteRequest, OutdoorRouteResponse
from app.services.outdoor import calculate_outdoor_route, nearest_building

router = APIRouter(prefix="/api/v1/campuses/{campus_id}/navigation", tags=["Outdoor Navigation v1"])


@router.post("/outdoor-route", response_model=OutdoorRouteResponse)
def outdoor_route(campus_id: int, data: OutdoorRouteRequest, request: Request, db: Session = Depends(get_db), viewer: User | None = Depends(get_current_user_optional)):
    rate_limiter.hit(
        f"outdoor-route:{client_ip(request)}:{viewer.id if viewer else 'anon'}",
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS * 2,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    return calculate_outdoor_route(db, viewer, campus_id, data)


@router.get("/nearest-building", response_model=NearestBuildingResponse)
def nearest(campus_id: int, latitude: float = Query(ge=-90, le=90), longitude: float = Query(ge=-180, le=180), db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return nearest_building(db, campus_id, latitude, longitude)
