"""Phase 4 campus-information service: buildings/floors/rooms per campus.

Writes require managing that campus (super admin or its campus admin).
Reads are classification-filtered in SQL via services.access; a room the
caller may not view is reported as 404 on detail endpoints so its
existence is not leaked.
"""

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.building import Building
from app.models.floor import Floor
from app.models.room import Room
from app.models.user import User
from app.schemas.campus_info import BuildingCreate, BuildingUpdate, FloorCreate, FloorUpdate, RoomCreate, RoomUpdate
from app.services.access import can_view_room, visible_classifications
from app.services.tenancy import assert_can_manage_campus

_CONFLICT = HTTPException(status_code=status.HTTP_409_CONFLICT, detail="a record with the same unique value already exists")
_NOT_FOUND = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="not found")


def _commit_or_conflict(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _CONFLICT


def get_building_or_404(db: Session, campus_id: int, building_id: int) -> Building:
    building = (
        db.query(Building)
        .filter(Building.id == building_id, Building.campus_id == campus_id)
        .first()
    )
    if not building:
        raise _NOT_FOUND
    return building


def get_floor_or_404(db: Session, building: Building, floor_id: int) -> Floor:
    floor = db.query(Floor).filter(Floor.id == floor_id, Floor.building_id == building.id).first()
    if not floor:
        raise _NOT_FOUND
    return floor


def get_room_or_404(db: Session, floor: Floor, room_id: int) -> Room:
    room = db.query(Room).filter(Room.id == room_id, Room.floor_id == floor.id).first()
    if not room:
        raise _NOT_FOUND
    return room


def _apply(data, obj, fields):
    for field in fields:
        value = getattr(data, field)
        if value is not None:
            setattr(obj, field, value)


# --- Buildings --------------------------------------------------------------


def create_building(db: Session, user: User, campus_id: int, data: BuildingCreate) -> Building:
    assert_can_manage_campus(db, user, campus_id)
    building = Building(campus_id=campus_id, **data.model_dump())
    db.add(building)
    _commit_or_conflict(db)
    db.refresh(building)
    return building


def list_buildings(db: Session, campus_id: int) -> list:
    return db.query(Building).filter(Building.campus_id == campus_id).order_by(Building.id).all()


def update_building(db: Session, user: User, campus_id: int, building_id: int, data: BuildingUpdate) -> Building:
    assert_can_manage_campus(db, user, campus_id)
    building = get_building_or_404(db, campus_id, building_id)
    _apply(data, building, ["building_name", "building_code", "description", "latitude", "longitude"])
    _commit_or_conflict(db)
    db.refresh(building)
    return building


def delete_building(db: Session, user: User, campus_id: int, building_id: int) -> None:
    assert_can_manage_campus(db, user, campus_id)
    building = get_building_or_404(db, campus_id, building_id)
    db.delete(building)
    db.commit()


# --- Floors -----------------------------------------------------------------


def create_floor(db: Session, user: User, campus_id: int, building_id: int, data: FloorCreate) -> Floor:
    assert_can_manage_campus(db, user, campus_id)
    building = get_building_or_404(db, campus_id, building_id)
    floor = Floor(building_id=building.id, **data.model_dump())
    db.add(floor)
    _commit_or_conflict(db)
    db.refresh(floor)
    return floor


def list_floors(db: Session, campus_id: int, building_id: int) -> list:
    building = get_building_or_404(db, campus_id, building_id)
    return db.query(Floor).filter(Floor.building_id == building.id).order_by(Floor.id).all()


def update_floor(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, data: FloorUpdate) -> Floor:
    assert_can_manage_campus(db, user, campus_id)
    floor = get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)
    _apply(data, floor, ["floor_name", "floor_number"])
    _commit_or_conflict(db)
    db.refresh(floor)
    return floor


def delete_floor(db: Session, user: User, campus_id: int, building_id: int, floor_id: int) -> None:
    assert_can_manage_campus(db, user, campus_id)
    floor = get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)
    db.delete(floor)
    db.commit()


# --- Rooms ------------------------------------------------------------------


def create_room(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, data: RoomCreate) -> Room:
    assert_can_manage_campus(db, user, campus_id)
    floor = get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)
    room = Room(floor_id=floor.id, **data.model_dump())
    db.add(room)
    _commit_or_conflict(db)
    db.refresh(room)
    return room


def list_rooms(db: Session, viewer: User | None, campus_id: int, building_id: int, floor_id: int) -> list:
    floor = get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)
    allowed = visible_classifications(db, viewer, campus_id)
    return (
        db.query(Room)
        .filter(Room.floor_id == floor.id, Room.access_classification.in_(sorted(allowed, key=lambda c: c.value)))
        .order_by(Room.id)
        .all()
    )


def get_room_for_view(db: Session, viewer: User | None, campus_id: int, building_id: int, floor_id: int, room_id: int) -> Room:
    room = get_room_or_404(db, get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id), room_id)
    if not can_view_room(db, viewer, room):
        raise _NOT_FOUND
    return room


def update_room(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, room_id: int, data: RoomUpdate) -> Room:
    assert_can_manage_campus(db, user, campus_id)
    room = get_room_or_404(db, get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id), room_id)
    _apply(data, room, ["room_name", "room_number", "room_type", "capacity", "description", "access_classification", "plan_x", "plan_y"])
    _commit_or_conflict(db)
    db.refresh(room)
    return room


def delete_room(db: Session, user: User, campus_id: int, building_id: int, floor_id: int, room_id: int) -> None:
    assert_can_manage_campus(db, user, campus_id)
    room = get_room_or_404(db, get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id), room_id)
    db.delete(room)
    db.commit()
