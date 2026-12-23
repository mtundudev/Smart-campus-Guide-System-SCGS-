from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.schemas.location import LocationCreate, LocationResponse, LocationUpdate
from app.services.location import (
    Update_location_info,
    create_location,
    delete_location_info,
    show_all_location,
    show_location,
)

router = APIRouter(tags=["Location Management"], prefix="/Location")


@router.post("/create", response_model=LocationResponse, status_code=status.HTTP_201_CREATED)
def create(data: LocationCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return create_location(data, db)


@router.get("", response_model=list[LocationResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return show_all_location(db, limit=limit, offset=offset)


@router.get("/{id}", response_model=LocationResponse)
def show(id: int, db: Session = Depends(get_db)):
    return show_location(id, db)


@router.put("/{id}", response_model=LocationResponse)
def update_info(id: int, data: LocationUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return Update_location_info(id, data, db)


@router.delete("/{id}")
def delete(id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return delete_location_info(id, db)
