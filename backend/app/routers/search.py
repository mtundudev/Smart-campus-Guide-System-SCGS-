from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user_optional
from app.models.room import AccessClassification
from app.models.user import User
from app.schemas.search import SearchResponse, SuggestionsResponse
from app.services.history import record_search
from app.services.search import search_rooms, search_suggestions

router = APIRouter(prefix="/api/v1/campuses/{campus_id}/search", tags=["Search v1"])


@router.get("", response_model=SearchResponse)
def search(
    campus_id: int,
    request: Request,
    q: str = Query(min_length=1),
    room_type: str | None = None,
    building_id: int | None = None,
    floor_id: int | None = None,
    access_classification: AccessClassification | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    rate_limiter.hit(
        f"search:{client_ip(request)}:{viewer.id if viewer else 'anon'}",
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS * 4,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    result = search_rooms(
        db, viewer, campus_id, q,
        room_type=room_type, building_id=building_id, floor_id=floor_id,
        classification=access_classification, limit=limit, offset=offset,
    )
    record_search(db, viewer, campus_id, q)
    return result


@router.get("/suggestions", response_model=SuggestionsResponse)
def suggestions(
    campus_id: int,
    q: str = Query(min_length=1),
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_current_user_optional),
):
    return {"suggestions": search_suggestions(db, viewer, campus_id, q)}
