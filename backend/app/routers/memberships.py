from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.tenancy import MembershipStatus
from app.models.user import User
from app.schemas.tenancy import MembershipCreate, MembershipRequestCreate, MembershipResponse, MembershipUpdate
from app.services.tenancy import create_membership, list_memberships, my_memberships, request_membership, update_membership

router = APIRouter(prefix="/api/v1/campuses/{campus_id}/memberships", tags=["Memberships v1"])
me_router = APIRouter(prefix="/api/v1/users/me", tags=["Memberships v1"])


@me_router.get("/memberships", response_model=list[MembershipResponse])
def my_list(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return my_memberships(db, current_user)


@router.get("", response_model=list[MembershipResponse])
def list_for_campus(campus_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user), status_filter: MembershipStatus | None = Query(default=None, alias="status")):
    return list_memberships(db, current_user, campus_id, status_filter)


@router.post("/request", response_model=MembershipResponse, status_code=status.HTTP_201_CREATED)
def request(campus_id: int, data: MembershipRequestCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return request_membership(db, current_user, campus_id, data.role)


@router.post("", response_model=MembershipResponse, status_code=status.HTTP_201_CREATED)
def create(campus_id: int, data: MembershipCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_membership(db, current_user, campus_id, data)


@router.patch("/{membership_id}", response_model=MembershipResponse)
def update(campus_id: int, membership_id: int, data: MembershipUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return update_membership(db, current_user, campus_id, membership_id, data)
