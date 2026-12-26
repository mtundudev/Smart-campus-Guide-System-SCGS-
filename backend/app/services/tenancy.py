"""Phase 3 tenancy service: universities, campuses, memberships, isolation.

Authorization model:
- Super admin: users.is_super_admin, with a compatibility shim for legacy
  users.role == ADMIN (pre-Phase-3 accounts; shim removed when the legacy
  role column is retired in the Phase 4/9 schema cleanup).
- Campus admin: APPROVED CampusMembership with role CAMPUS_ADMIN on that campus.
- Student/staff privileges in a campus require an APPROVED membership; a
  declared registration type alone grants nothing (Spec §5).
"""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import Hash
from app.models.tenancy import Campus, CampusMembership, MembershipRole, MembershipStatus, University
from app.models.user import RoleEnum, User
from app.schemas.tenancy import CampusAdminCreate, CampusCreate, CampusUpdate, MembershipCreate, MembershipUpdate, UniversityCreate, UniversityUpdate

_FORBIDDEN = HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="not authorized for this campus")


def is_super_admin(user: User) -> bool:
    return bool(user.is_super_admin) or user.role == RoleEnum.admin


def assert_super_admin(user: User) -> None:
    if not is_super_admin(user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="super administrator required")


def get_university_or_404(db: Session, university_id: int) -> University:
    university = db.query(University).filter(University.id == university_id).first()
    if not university:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="university not found")
    return university


def get_campus_or_404(db: Session, campus_id: int) -> Campus:
    campus = db.query(Campus).filter(Campus.id == campus_id).first()
    if not campus:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="campus not found")
    return campus


def get_membership(db: Session, user_id: int, campus_id: int) -> CampusMembership | None:
    return (
        db.query(CampusMembership)
        .filter(CampusMembership.user_id == user_id, CampusMembership.campus_id == campus_id)
        .first()
    )


def effective_campus_role(db: Session, user: User | None, campus_id: int) -> MembershipRole:
    """Role a user effectively holds on a campus (VISITOR unless approved)."""
    if user is None:
        return MembershipRole.visitor
    membership = get_membership(db, user.id, campus_id)
    if membership and membership.status == MembershipStatus.approved:
        return membership.role
    return MembershipRole.visitor


def can_manage_campus(db: Session, user: User, campus_id: int) -> bool:
    if is_super_admin(user):
        return True
    return effective_campus_role(db, user, campus_id) == MembershipRole.campus_admin


def assert_can_manage_campus(db: Session, user: User, campus_id: int) -> Campus:
    campus = get_campus_or_404(db, campus_id)
    if not can_manage_campus(db, user, campus_id):
        raise _FORBIDDEN
    return campus


def _apply(data, obj, fields):
    for field in fields:
        value = getattr(data, field)
        if value is not None:
            setattr(obj, field, value)


# --- Universities -----------------------------------------------------------


def create_university(db: Session, current_user: User, data: UniversityCreate) -> University:
    assert_super_admin(current_user)
    university = University(**data.model_dump())
    db.add(university)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="university name or short name already exists")
    db.refresh(university)
    return university


def update_university(db: Session, current_user: User, university_id: int, data: UniversityUpdate) -> University:
    assert_super_admin(current_user)
    university = get_university_or_404(db, university_id)
    _apply(data, university, ["name", "short_name", "country", "region", "website", "status"])
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="university name or short name already exists")
    db.refresh(university)
    return university


def delete_university(db: Session, current_user: User, university_id: int) -> None:
    assert_super_admin(current_user)
    university = get_university_or_404(db, university_id)
    if db.query(Campus).filter(Campus.university_id == university_id).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="university has campuses; deactivate it instead of deleting",
        )
    db.delete(university)
    db.commit()


# --- Campuses ---------------------------------------------------------------


def create_campus(db: Session, current_user: User, data: CampusCreate) -> Campus:
    assert_super_admin(current_user)
    get_university_or_404(db, data.university_id)
    campus = Campus(**data.model_dump())
    db.add(campus)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="campus name already exists for this university")
    db.refresh(campus)
    return campus


def update_campus(db: Session, current_user: User, campus_id: int, data: CampusUpdate) -> Campus:
    # Super admin, or an approved CAMPUS_ADMIN of this campus only (Spec §4B).
    campus = assert_can_manage_campus(db, current_user, campus_id)
    _apply(data, campus, ["name", "description", "address", "latitude", "longitude"])
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="campus name already exists for this university")
    db.refresh(campus)
    return campus


def delete_campus(db: Session, current_user: User, campus_id: int) -> None:
    assert_super_admin(current_user)
    campus = get_campus_or_404(db, campus_id)
    if db.query(CampusMembership).filter(CampusMembership.campus_id == campus_id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="campus has memberships; remove them first")
    db.delete(campus)
    db.commit()


# --- Memberships ------------------------------------------------------------


def _decorate(membership: CampusMembership) -> CampusMembership:
    if membership.user:
        membership.user_email = membership.user.email
        membership.user_full_name = membership.user.full_name
    return membership


def request_membership(db: Session, current_user: User, campus_id: int, role: MembershipRole) -> CampusMembership:
    get_campus_or_404(db, campus_id)
    if get_membership(db, current_user.id, campus_id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="membership already exists for this campus")
    membership = CampusMembership(user_id=current_user.id, campus_id=campus_id, role=role, status=MembershipStatus.pending)
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return _decorate(membership)


def create_membership(db: Session, current_user: User, campus_id: int, data: MembershipCreate) -> CampusMembership:
    assert_can_manage_campus(db, current_user, campus_id)
    if not db.query(User).filter(User.id == data.user_id).first():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="user not found")
    if get_membership(db, data.user_id, campus_id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="membership already exists for this campus")
    membership = CampusMembership(user_id=data.user_id, campus_id=campus_id, role=data.role, status=data.status)
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return _decorate(membership)


def list_memberships(db: Session, current_user: User, campus_id: int, status_filter: MembershipStatus | None) -> list:
    assert_can_manage_campus(db, current_user, campus_id)
    query = db.query(CampusMembership).filter(CampusMembership.campus_id == campus_id)
    if status_filter is not None:
        query = query.filter(CampusMembership.status == status_filter)
    return [_decorate(m) for m in query.order_by(CampusMembership.id).all()]


def update_membership(db: Session, current_user: User, campus_id: int, membership_id: int, data: MembershipUpdate) -> CampusMembership:
    assert_can_manage_campus(db, current_user, campus_id)
    membership = (
        db.query(CampusMembership)
        .filter(CampusMembership.id == membership_id, CampusMembership.campus_id == campus_id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="membership not found")
    new_status = data.status or membership.status
    target_user = db.query(User).filter(User.id == membership.user_id).first()
    if (
        new_status == MembershipStatus.approved
        and membership.role in (MembershipRole.student, MembershipRole.staff)
        and target_user is not None
        and target_user.email_verified_at is None
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="student/staff membership requires a verified email",
        )
    _apply(data, membership, ["role", "status"])
    db.commit()
    db.refresh(membership)
    return _decorate(membership)


def my_memberships(db: Session, current_user: User) -> list:
    rows = db.query(CampusMembership).filter(CampusMembership.user_id == current_user.id).order_by(CampusMembership.id).all()
    return [_decorate(m) for m in rows]


def create_campus_admin_account(db: Session, current_user: User, data: CampusAdminCreate) -> CampusMembership:
    """Super admin creates a campus-admin account + approved membership."""
    assert_super_admin(current_user)
    get_campus_or_404(db, data.campus_id)
    email = data.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="email already exists")
    # Legacy global role is a placeholder (STAFF grants nothing today); the
    # real privilege is the approved CAMPUS_ADMIN membership below.
    user = User(
        full_name=data.full_name,
        email=email,
        password=Hash.password_hash(data.password),
        role=RoleEnum.staff,
    )
    db.add(user)
    db.flush()
    membership = CampusMembership(
        user_id=user.id,
        campus_id=data.campus_id,
        role=MembershipRole.campus_admin,
        status=MembershipStatus.approved,
    )
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return _decorate(membership)
