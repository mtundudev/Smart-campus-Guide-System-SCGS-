from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.models.floor import Floor
from app.models.location import Location
from app.models.room import Room
from app.schemas.location import LocationCreate, LocationUpdate


def _not_found(id: int):
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"location with id {id} not found")


def _location_query(db: Session):
    return db.query(Location).options(selectinload(Location.room).selectinload(Room.floor).selectinload(Floor.building))


def _ensure_room(room_id: int, db: Session, exclude_location_id: int = None) -> None:
    if not db.query(Room).filter(Room.id == room_id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="target room not found")
    query = db.query(Location).filter(Location.room_id == room_id)
    if exclude_location_id is not None:
        query = query.filter(Location.id != exclude_location_id)
    if query.first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="location already exists for this room")


def create_location(data: LocationCreate, db: Session) -> Location:
    _ensure_room(data.room_id, db)
    location = Location(**data.model_dump())
    db.add(location)
    db.commit()
    return _location_query(db).filter(Location.id == location.id).first()


def show_all_location(db: Session, *, limit: int = 50, offset: int = 0) -> list[Location]:
    return _location_query(db).order_by(Location.id).offset(offset).limit(limit).all()


def show_location(id: int, db: Session) -> Location:
    location = _location_query(db).filter(Location.id == id).first()
    if not location:
        raise _not_found(id)
    return location


def Update_location_info(id: int, data: LocationUpdate, db: Session) -> Location:
    location = db.query(Location).filter(Location.id == id).first()
    if not location:
        raise _not_found(id)
    updates = data.model_dump(exclude_unset=True)
    if "room_id" in updates and updates["room_id"] is not None:
        _ensure_room(updates["room_id"], db, exclude_location_id=id)
    for field, value in updates.items():
        if value is not None:
            setattr(location, field, value)

    db.commit()
    return show_location(id, db)


def delete_location_info(id: int, db: Session) -> dict:
    location = db.query(Location).filter(Location.id == id).first()
    if not location:
        raise _not_found(id)
    db.delete(location)
    db.commit()
    return {"message": "location deleted successfully"}
