from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, get_current_user_optional
from app.models.user import User
from app.schemas.campus_info import (
    BuildingCreate,
    BuildingResponse,
    BuildingUpdate,
    FloorCreate,
    FloorResponse,
    FloorUpdate,
    RoomCreate,
    RoomResponse,
    RoomUpdate,
)
from app.services.campus_info import (
    create_building,
    create_floor,
    create_room,
    delete_building,
    delete_floor,
    delete_room,
    get_building_or_404,
    get_floor_or_404,
    get_room_for_view,
    list_buildings,
    list_floors,
    list_rooms,
    update_building,
    update_floor,
    update_room,
)

router = APIRouter(prefix="/api/v1/campuses/{campus_id}", tags=["Campus Info v1"])


# --- Buildings --------------------------------------------------------------


@router.post("/buildings", response_model=BuildingResponse, status_code=status.HTTP_201_CREATED)
def create_b(campus_id: int, data: BuildingCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_building(db, current_user, campus_id, data)


@router.get("/buildings", response_model=list[BuildingResponse])
def list_b(campus_id: int, db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return list_buildings(db, campus_id)


@router.get("/buildings/{building_id}", response_model=BuildingResponse)
def show_b(campus_id: int, building_id: int, db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return get_building_or_404(db, campus_id, building_id)


@router.put("/buildings/{building_id}", response_model=BuildingResponse)
def update_b(campus_id: int, building_id: int, data: BuildingUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_building(db, current_user, campus_id, building_id, data)


@router.delete("/buildings/{building_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_b(campus_id: int, building_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_building(db, current_user, campus_id, building_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Floors -----------------------------------------------------------------


@router.post("/buildings/{building_id}/floors", response_model=FloorResponse, status_code=status.HTTP_201_CREATED)
def create_f(campus_id: int, building_id: int, data: FloorCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_floor(db, current_user, campus_id, building_id, data)


@router.get("/buildings/{building_id}/floors", response_model=list[FloorResponse])
def list_f(campus_id: int, building_id: int, db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return list_floors(db, campus_id, building_id)


@router.get("/buildings/{building_id}/floors/{floor_id}", response_model=FloorResponse)
def show_f(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return get_floor_or_404(db, get_building_or_404(db, campus_id, building_id), floor_id)


@router.put("/buildings/{building_id}/floors/{floor_id}", response_model=FloorResponse)
def update_f(campus_id: int, building_id: int, floor_id: int, data: FloorUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_floor(db, current_user, campus_id, building_id, floor_id, data)


@router.delete("/buildings/{building_id}/floors/{floor_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_f(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_floor(db, current_user, campus_id, building_id, floor_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Rooms ------------------------------------------------------------------


@router.post("/buildings/{building_id}/floors/{floor_id}/rooms", response_model=RoomResponse, status_code=status.HTTP_201_CREATED)
def create_r(campus_id: int, building_id: int, floor_id: int, data: RoomCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_room(db, current_user, campus_id, building_id, floor_id, data)


@router.get("/buildings/{building_id}/floors/{floor_id}/rooms", response_model=list[RoomResponse])
def list_r(campus_id: int, building_id: int, floor_id: int, db: Session = Depends(get_db), viewer: User | None = Depends(get_current_user_optional)):
    return list_rooms(db, viewer, campus_id, building_id, floor_id)


@router.get("/buildings/{building_id}/floors/{floor_id}/rooms/{room_id}", response_model=RoomResponse)
def show_r(campus_id: int, building_id: int, floor_id: int, room_id: int, db: Session = Depends(get_db), viewer: User | None = Depends(get_current_user_optional)):
    return get_room_for_view(db, viewer, campus_id, building_id, floor_id, room_id)


@router.put("/buildings/{building_id}/floors/{floor_id}/rooms/{room_id}", response_model=RoomResponse)
def update_r(campus_id: int, building_id: int, floor_id: int, room_id: int, data: RoomUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_room(db, current_user, campus_id, building_id, floor_id, room_id, data)


@router.delete("/buildings/{building_id}/floors/{floor_id}/rooms/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_r(campus_id: int, building_id: int, floor_id: int, room_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_room(db, current_user, campus_id, building_id, floor_id, room_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
