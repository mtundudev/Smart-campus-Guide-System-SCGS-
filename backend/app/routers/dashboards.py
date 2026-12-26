from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.dashboards import (
    CampusOverviewResponse,
    FavoriteCreate,
    FavoriteResponse,
    MessageResponse,
    NavigationHistoryResponse,
    PlatformStatsResponse,
    SearchHistoryResponse,
)
from app.services.dashboards import campus_overview, platform_stats
from app.services.history import (
    add_favorite,
    clear_search_history,
    list_favorites,
    list_navigation_history,
    list_search_history,
    remove_favorite,
)

me_router = APIRouter(prefix="/api/v1/users/me", tags=["Dashboard v1"])
admin_router = APIRouter(prefix="/api/v1/admin", tags=["Dashboard v1"])
campus_admin_router = APIRouter(prefix="/api/v1/campuses/{campus_id}/admin", tags=["Dashboard v1"])


@me_router.get("/favorites", response_model=list[FavoriteResponse])
def favorites(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_favorites(db, current_user)


@me_router.post("/favorites", response_model=FavoriteResponse, status_code=status.HTTP_201_CREATED)
def add_fav(data: FavoriteCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return add_favorite(db, current_user, data.room_id)


@me_router.delete("/favorites/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_fav(room_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    remove_favorite(db, current_user, room_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@me_router.get("/search-history", response_model=list[SearchHistoryResponse])
def search_history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_search_history(db, current_user)


@me_router.delete("/search-history", response_model=MessageResponse)
def clear_history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    clear_search_history(db, current_user)
    return {"detail": "search history cleared"}


@me_router.get("/navigation-history", response_model=list[NavigationHistoryResponse])
def navigation_history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return list_navigation_history(db, current_user)


@campus_admin_router.get("/overview", response_model=CampusOverviewResponse)
def overview(campus_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return campus_overview(db, current_user, campus_id)


@admin_router.get("/stats", response_model=PlatformStatsResponse)
def stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return platform_stats(db, current_user)
