from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.schemas.building import BuildingCreate, BuildingResponse, BuildingUpdate
from app.services.buildings import (
    Update_buiding_info,
    create_building,
    delete_building_info,
    show_all_buildings,
    show_building,
)

router = APIRouter(tags=["Building Management"], prefix="/Building")


@router.post("/create", response_model=BuildingResponse, status_code=status.HTTP_201_CREATED)
def create(data: BuildingCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return create_building(data, db)


@router.get("", response_model=list[BuildingResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return show_all_buildings(db, limit=limit, offset=offset)


@router.get("/{id}", response_model=BuildingResponse)
def show(id: int, db: Session = Depends(get_db)):
    return show_building(id, db)


@router.put("/{id}", response_model=BuildingResponse)
def update_info(id: int, data: BuildingUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return Update_buiding_info(id, data, db)


@router.delete("/{id}")
def delete(id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return delete_building_info(id, db)
