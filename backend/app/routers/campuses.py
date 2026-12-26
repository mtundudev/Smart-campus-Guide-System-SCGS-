from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, get_current_user_optional
from app.models.tenancy import Campus
from app.models.user import User
from app.schemas.tenancy import CampusCreate, CampusResponse, CampusUpdate
from app.services.tenancy import create_campus, delete_campus, get_campus_or_404, update_campus

router = APIRouter(prefix="/api/v1/campuses", tags=["Campuses v1"])


@router.get("", response_model=list[CampusResponse])
def list_campuses(db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional), university_id: int | None = None):
    # Public directory read (option 2: visitors can search public locations
    # without an account). Writes below remain authenticated/authorized.
    query = db.query(Campus)
    if university_id is not None:
        query = query.filter(Campus.university_id == university_id)
    return query.order_by(Campus.id).all()


@router.post("", response_model=CampusResponse, status_code=status.HTTP_201_CREATED)
def create(data: CampusCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_campus(db, current_user, data)


@router.get("/{campus_id}", response_model=CampusResponse)
def show(campus_id: int, db: Session = Depends(get_db), _: User | None = Depends(get_current_user_optional)):
    return get_campus_or_404(db, campus_id)


@router.put("/{campus_id}", response_model=CampusResponse)
def update(campus_id: int, data: CampusUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_campus(db, current_user, campus_id, data)


@router.delete("/{campus_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(campus_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_campus(db, current_user, campus_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
