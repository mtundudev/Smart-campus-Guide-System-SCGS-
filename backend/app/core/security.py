from datetime import datetime, timedelta, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
import bcrypt

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User, RoleEnum


oauth2_schema = OAuth2PasswordBearer(tokenUrl="Auth/login")
oauth2_optional_schema = OAuth2PasswordBearer(tokenUrl="Auth/login", auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise _UNAUTHORIZED


def _user_from_token(token: str, db: Session) -> User:
    payload = decode_token(token)
    raw_sub = payload.get("sub")
    if raw_sub is None:
        raise _UNAUTHORIZED
    try:
        user_id = int(raw_sub)
    except (TypeError, ValueError):
        raise _UNAUTHORIZED

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise _UNAUTHORIZED
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="account is not active")
    return user


def get_current_user(token: str = Depends(oauth2_schema), db: Session = Depends(get_db)) -> User:
    return _user_from_token(token, db)


def get_current_user_optional(
    token: str | None = Depends(oauth2_optional_schema), db: Session = Depends(get_db)
) -> User | None:
    """Anonymous (no token) -> None; a supplied invalid token still fails 401."""
    if not token:
        return None
    return _user_from_token(token, db)


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != RoleEnum.admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="only admin can access this resource")
    return current_user


def require_admin_or_staff(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in (RoleEnum.admin, RoleEnum.staff):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="only admin or staff can access this resource")
    return current_user


def require_admin_staff_or_student(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in (RoleEnum.admin, RoleEnum.student, RoleEnum.staff):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="only authorized users can access this resource")
    return current_user


class Hash:
    @staticmethod
    def password_hash(password: str) -> str:
        password_bytes = password.encode("utf-8")
        if len(password_bytes) > 72:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="password must be at most 72 bytes")
        return bcrypt.hashpw(password_bytes, bcrypt.gensalt()).decode("utf-8")

    @staticmethod
    def password_verify(plain_password: str, hashed_password: str) -> bool:
        try:
            plain_bytes = plain_password.encode("utf-8")
            hashed_bytes = hashed_password.encode("utf-8")
            if len(plain_bytes) > 72:
                return False
            return bcrypt.checkpw(plain_bytes, hashed_bytes)
        except (ValueError, TypeError):
            return False
