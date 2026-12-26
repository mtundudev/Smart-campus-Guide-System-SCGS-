"""Phase 9 history service: favorites, search + navigation history."""

import logging

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.building import Building
from app.models.floor import Floor
from app.models.history import Favorite, NavigationHistory, NavigationKind, SearchHistory
from app.models.room import Room
from app.models.user import User
from app.services.access import can_view_room

logger = logging.getLogger("scgs.history")


def _decorate_favorite(fav: Favorite) -> Favorite:
    room = fav.room
    if room:
        fav.room_name = room.room_name
        fav.room_number = room.room_number
        fav.access_classification = room.access_classification
        building = room.floor.building if room.floor else None
        fav.building_name = building.building_name if building else None
        fav.building_code = building.building_code if building else None
    return fav


def add_favorite(db: Session, user: User, room_id: int) -> Favorite:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room or not can_view_room(db, user, room):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="room not found")
    existing = db.query(Favorite).filter(Favorite.user_id == user.id, Favorite.room_id == room_id).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="already a favorite")
    fav = Favorite(user_id=user.id, room_id=room_id)
    db.add(fav)
    db.commit()
    db.refresh(fav)
    return _decorate_favorite(fav)


def list_favorites(db: Session, user: User) -> list:
    rows = db.query(Favorite).filter(Favorite.user_id == user.id).order_by(Favorite.created_at.desc()).all()
    # Drop favorites the user can no longer view (e.g. reclassified rooms).
    return [_decorate_favorite(f) for f in rows if f.room and can_view_room(db, user, f.room)]


def remove_favorite(db: Session, user: User, room_id: int) -> None:
    fav = db.query(Favorite).filter(Favorite.user_id == user.id, Favorite.room_id == room_id).first()
    if fav:
        db.delete(fav)
        db.commit()


def record_search(db: Session, user: User | None, campus_id: int, query: str) -> None:
    """Best-effort audit of authenticated searches; failures are logged, not hidden."""
    if user is None or not query.strip():
        return
    try:
        db.add(SearchHistory(user_id=user.id, campus_id=campus_id, query=query.strip()[:255]))
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Failed to record search history for user %s", user.id)


def list_search_history(db: Session, user: User, limit: int = 20) -> list:
    return (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == user.id)
        .order_by(SearchHistory.created_at.desc(), SearchHistory.id.desc())
        .limit(limit)
        .all()
    )


def clear_search_history(db: Session, user: User) -> None:
    db.query(SearchHistory).filter(SearchHistory.user_id == user.id).delete()
    db.commit()


def record_navigation(
    db: Session,
    user: User | None,
    campus_id: int,
    kind: NavigationKind,
    detail: str | None,
    distance_m: float | None,
    duration_seconds: float | None,
) -> None:
    if user is None:
        return
    try:
        db.add(
            NavigationHistory(
                user_id=user.id,
                campus_id=campus_id,
                kind=kind,
                detail=(detail or "")[:255] or None,
                distance_m=distance_m,
                duration_seconds=duration_seconds,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Failed to record navigation history for user %s", user.id)


def list_navigation_history(db: Session, user: User, limit: int = 20) -> list:
    return (
        db.query(NavigationHistory)
        .filter(NavigationHistory.user_id == user.id)
        .order_by(NavigationHistory.created_at.desc(), NavigationHistory.id.desc())
        .limit(limit)
        .all()
    )
