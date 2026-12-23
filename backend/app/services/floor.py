from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.building import Building
from app.models.floor import Floor
from app.schemas.floor import FloorCreate, FloorUpdate


def _not_found(id: int):
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"floor with id {id} not found")


def _ensure_building(building_id: int, db: Session) -> None:
    if not db.query(Building).filter(Building.id == building_id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="target building not found")


def _ensure_unique(building_id: int, floor_name: str, floor_number, db: Session, exclude_id: int = None) -> None:
    query = db.query(Floor).filter(Floor.building_id == building_id)
    if exclude_id is not None:
        query = query.filter(Floor.id != exclude_id)
    if query.filter(Floor.floor_name == floor_name).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="floor name already exists in this building")
    if floor_number is not None and query.filter(Floor.floor_number == floor_number).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="floor number already exists in this building")


def create_floor(data: FloorCreate, db: Session) -> Floor:
    _ensure_building(data.building_id, db)
    last_number = db.query(func.max(Floor.floor_number)).filter(Floor.building_id == data.building_id).scalar()
    floor_number = 0 if last_number is None else last_number + 1
    _ensure_unique(data.building_id, data.floor_name, floor_number, db)

    floor = Floor(
        building_id=data.building_id,
        floor_name=data.floor_name,
        floor_number=floor_number,
    )
    db.add(floor)
    db.commit()
    db.refresh(floor)
    return floor


def show_all_floor(db: Session, *, limit: int = 50, offset: int = 0) -> list[Floor]:
    return db.query(Floor).order_by(Floor.id).offset(offset).limit(limit).all()


def showfloor(id: int, db: Session) -> Floor:
    floor = db.query(Floor).filter(Floor.id == id).first()
    if not floor:
        raise _not_found(id)
    return floor


def Update_floor_info(id: int, data: FloorUpdate, db: Session) -> Floor:
    floor = showfloor(id, db)
    updates = data.model_dump(exclude_unset=True)
    building_id = updates.get("building_id", floor.building_id)
    _ensure_building(building_id, db)
    floor_name = updates.get("floor_name", floor.floor_name)
    floor_number = updates.get("floor_number", floor.floor_number)
    _ensure_unique(building_id, floor_name, floor_number, db, exclude_id=id)

    for field, value in updates.items():
        if value is not None:
            setattr(floor, field, value)

    db.commit()
    db.refresh(floor)
    return floor


def delete_floor_info(id: int, db: Session) -> dict:
    floor = showfloor(id, db)
    db.delete(floor)
    db.commit()
    return {"message": "floor deleted successfully"}
