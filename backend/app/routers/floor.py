from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.schemas.floor import FloorCreate, FloorResponse, FloorUpdate
from app.services.floor import (
    Update_floor_info,
    create_floor,
    delete_floor_info,
    show_all_floor,
    showfloor,
)

router = APIRouter(tags=["Floor Management"], prefix="/Floor")


@router.post("/create", response_model=FloorResponse, status_code=status.HTTP_201_CREATED)
def create(data: FloorCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return create_floor(data, db)


@router.get("", response_model=list[FloorResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return show_all_floor(db, limit=limit, offset=offset)


@router.get("/{id}", response_model=FloorResponse)
def show(id: int, db: Session = Depends(get_db)):
    return showfloor(id, db)


@router.put("/{id}", response_model=FloorResponse)
def update_info(id: int, data: FloorUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return Update_floor_info(id, data, db)


@router.delete("/{id}")
def delete(id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return delete_floor_info(id, db)
