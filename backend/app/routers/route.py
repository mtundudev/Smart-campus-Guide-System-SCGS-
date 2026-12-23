from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.schemas.route import RouteCreate, RouteResponse, RouteUpdate
from app.services.route import (
    Update_route_info,
    create_route,
    delete_route_info,
    show_all_routes,
    show_route,
)

router = APIRouter(tags=["Route Management"], prefix="/Route")


@router.post("/create", response_model=RouteResponse, status_code=status.HTTP_201_CREATED)
def create(data: RouteCreate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return create_route(data, db)


@router.get("", response_model=list[RouteResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return show_all_routes(db, limit=limit, offset=offset)


@router.get("/{id}", response_model=RouteResponse)
def show(id: int, db: Session = Depends(get_db)):
    return show_route(id, db)


@router.put("/{id}", response_model=RouteResponse)
def update_info(id: int, data: RouteUpdate, db: Session = Depends(get_db), _=Depends(require_admin)):
    return Update_route_info(id, data, db)


@router.delete("/{id}")
def delete(id: int, db: Session = Depends(get_db), _=Depends(require_admin)):
    return delete_route_info(id, db)
