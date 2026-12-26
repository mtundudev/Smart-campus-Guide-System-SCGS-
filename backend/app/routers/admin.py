from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.tenancy import CampusAdminCreate, MembershipResponse
from app.services.tenancy import create_campus_admin_account

router = APIRouter(prefix="/api/v1/admin", tags=["Admin v1"])


@router.post("/campus-admins", response_model=MembershipResponse, status_code=status.HTTP_201_CREATED)
def create_campus_admin(data: CampusAdminCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return create_campus_admin_account(db, current_user, data)
