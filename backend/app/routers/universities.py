from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.tenancy import University, UniversityStatus
from app.models.user import User
from app.schemas.tenancy import UniversityCreate, UniversityResponse, UniversityUpdate
from app.services.tenancy import create_university, delete_university, get_university_or_404, update_university

router = APIRouter(prefix="/api/v1/universities", tags=["Universities v1"])


@router.get("", response_model=list[UniversityResponse])
def list_universities(db: Session = Depends(get_db), _: User = Depends(get_current_user), status_filter: UniversityStatus | None = Query(default=None, alias="status")):
    query = db.query(University)
    if status_filter is not None:
        query = query.filter(University.status == status_filter)
    return query.order_by(University.id).all()


@router.post("", response_model=UniversityResponse, status_code=status.HTTP_201_CREATED)
def create(data: UniversityCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_university(db, current_user, data)


@router.get("/{university_id}", response_model=UniversityResponse)
def show(university_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return get_university_or_404(db, university_id)


@router.put("/{university_id}", response_model=UniversityResponse)
def update(university_id: int, data: UniversityUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_university(db, current_user, university_id, data)


@router.delete("/{university_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(university_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delete_university(db, current_user, university_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
