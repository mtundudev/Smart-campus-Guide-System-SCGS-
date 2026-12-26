from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.models.floor import Floor
from app.models.room import AccessClassification, Room
from app.schemas.room import RoomCreate, RoomUpdate


def _not_found(id: int):
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"room with id {id} not found")


def _ensure_floor(floor_id, db: Session) -> None:
    if floor_id is not None and not db.query(Floor).filter(Floor.id == floor_id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="target floor not found")


def _room_query(db: Session):
    return db.query(Room).options(selectinload(Room.floor).selectinload(Floor.building))


def create_room(data: RoomCreate, db: Session) -> Room:
    _ensure_floor(data.floor_id, db)
    if db.query(Room).filter(Room.room_name == data.room_name).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="room name already exists")

    room = Room(**data.model_dump())
    db.add(room)
    db.commit()
    return _room_query(db).filter(Room.id == room.id).first()


def show_all_room(db: Session, *, limit: int = 50, offset: int = 0) -> list[Room]:
    # Legacy public reads: PUBLIC rooms only (Phase 4, Spec §8). Authorized
    # read surfaces are the /api/v1 campus-info endpoints.
    return (
        _room_query(db)
        .filter(Room.access_classification == AccessClassification.public)
        .order_by(Room.id)
        .offset(offset)
        .limit(limit)
        .all()
    )


def show_room(id: int, db: Session) -> Room:
    room = _room_query(db).filter(Room.id == id, Room.access_classification == AccessClassification.public).first()
    if not room:
        raise _not_found(id)
    return room


def Update_room_info(id: int, data: RoomUpdate, db: Session) -> Room:
    room = db.query(Room).filter(Room.id == id).first()
    if not room:
        raise _not_found(id)
    updates = data.model_dump(exclude_unset=True)
    _ensure_floor(updates.get("floor_id", room.floor_id), db)
    new_name = updates.get("room_name", room.room_name)
    if new_name != room.room_name and db.query(Room).filter(Room.room_name == new_name, Room.id != id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="room name already exists")

    for field, value in updates.items():
        if value is not None:
            setattr(room, field, value)

    db.commit()
    # Admin update path: return the room regardless of classification
    # (show_room is the PUBLIC-filtered public read).
    return _room_query(db).filter(Room.id == id).first()


def delete_room_info(id: int, db: Session) -> dict:
    room = db.query(Room).filter(Room.id == id).first()
    if not room:
        raise _not_found(id)
    db.delete(room)
    db.commit()
    return {"message": "room deleted successfully"}
