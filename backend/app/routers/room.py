from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.schemas.room import RoomCreate, RoomResponse, RoomUpdate
from app.services.room import (
    Update_room_info,
    create_room,
    delete_room_info,
    show_all_room,
    show_room,
)

router = APIRouter(tags=["Room Management"], prefix="/Room")


@router.post("/create", response_model=RoomResponse, status_code=status.HTTP_201_CREATED)
def create(data: RoomCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return create_room(data, db)


@router.get("", response_model=list[RoomResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return show_all_room(db, limit=limit, offset=offset)


@router.get("/{id}", response_model=RoomResponse)
def show(id: int, db: Session = Depends(get_db)):
    return show_room(id, db)


@router.put("/{id}", response_model=RoomResponse)
def update_info(id: int, data: RoomUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return Update_room_info(id, data, db)


@router.delete("/{id}")
def delete(id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return delete_room_info(id, db)
