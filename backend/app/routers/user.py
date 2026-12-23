from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import STATIC_DIR
from app.core.database import get_db
from app.core.security import Hash, get_current_user, require_admin
from app.models.user import User
from app.schemas.user import (
    PasswordUpdate,
    ProfilePictureResponse,
    UserResponse,
    UserUpdate,
)
from app.services.user import deleteuser, showuser

router = APIRouter(prefix="/User", tags=["User Management"])

_ALLOWED_IMAGE_TYPES = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}
_MAX_IMAGE_BYTES = 2 * 1024 * 1024


@router.get("/me", response_model=UserResponse)
def my_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/", response_model=list[UserResponse])
def show_all(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return showuser(db, limit=limit, offset=offset)


@router.put("/me", response_model=UserResponse)
def update_profile(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    updates = data.model_dump(exclude_unset=True)
    new_email = updates.get("email")
    if new_email and new_email != current_user.email:
        if db.query(User).filter(User.email == new_email, User.id != current_user.id).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="email already exists")
    for field, value in updates.items():
        if value is not None:
            setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.put("/password", response_model=UserResponse)
def change_password(
    data: PasswordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not Hash.password_verify(data.current_password, current_user.password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="wrong current password")
    current_user.password = Hash.password_hash(data.new_password)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.delete("/me")
def delete_my_account(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(current_user)
    db.commit()
    return {"message": "your account was deleted successfully"}


@router.delete("/{id}")
def delete_user(id: int, db: Session = Depends(get_db), current_user: User = Depends(require_admin)):
    if id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="use DELETE /User/me to delete your own account")
    return deleteuser(id, db)


@router.post("/me/upload_image", response_model=ProfilePictureResponse)
def upload_profile(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    extension = _ALLOWED_IMAGE_TYPES.get(file.content_type)
    if not extension:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="unsupported image type; upload PNG, JPEG or WebP",
        )

    content = file.file.read(_MAX_IMAGE_BYTES + 1)
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="empty file")
    if len(content) > _MAX_IMAGE_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="image exceeds 2 MB")

    upload_dir = STATIC_DIR / "profile-pics"
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"user_{current_user.id}.{extension}"

    if current_user.profile_picture:
        old_path = STATIC_DIR / current_user.profile_picture.removeprefix("/static/")
        if old_path.parent == upload_dir and old_path.exists():
            old_path.unlink()

    (upload_dir / filename).write_bytes(content)
    current_user.profile_picture = f"/static/profile-pics/{filename}"
    db.commit()
    db.refresh(current_user)

    return {"message": "profile picture uploaded", "path": current_user.profile_picture}
