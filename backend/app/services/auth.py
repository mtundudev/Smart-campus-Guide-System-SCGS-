import hashlib
import secrets
import uuid
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import Hash, create_access_token
from app.models._timestamps import utcnow
from app.models.auth_tokens import EmailVerificationToken, PasswordResetToken, RefreshToken
from app.models.user import RoleEnum, User
from app.schemas.auth import RegisterRequest
from app.schemas.user import UserRegister
from app.services.email import send_email


def registeruser(data: UserRegister, db: Session) -> User:
    existing = db.query(User).filter(User.email == data.email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="email already exists")

    user = User(
        full_name=data.full_name,
        email=data.email,
        password=Hash.password_hash(data.password),
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def loginuser(email: str, password: str, db: Session) -> dict:
    user = db.query(User).filter(User.email == email).first()
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="invalid email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not user or not Hash.password_verify(password, user.password):
        raise invalid
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="account is not active")

    token = create_access_token({"sub": str(user.id)})
    return {"access_token": token, "token_type": "Bearer"}


# ---------------------------------------------------------------------------
# Phase 2 (Smart Campus Compass): email verification, refresh-token
# rotation, password reset. Raw tokens are returned/emailed once and only
# their SHA-256 hash is stored.
# ---------------------------------------------------------------------------

_UNAUTHORIZED_REFRESH = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="invalid or expired refresh token",
    headers={"WWW-Authenticate": "Bearer"},
)


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _issue_single_use_token(db: Session, model, user: User, lifetime: timedelta) -> str:
    """Invalidate prior unconsumed tokens for the user, then mint a new one."""
    now = utcnow()
    for row in db.query(model).filter(model.user_id == user.id, model.consumed_at.is_(None)).all():
        row.consumed_at = now
    raw = secrets.token_urlsafe(32)
    db.add(model(user_id=user.id, token_hash=_hash_token(raw), expires_at=now + lifetime))
    db.commit()
    return raw


def _valid_single_use_token(db: Session, model, raw: str):
    row = db.query(model).filter(model.token_hash == _hash_token(raw)).first()
    if not row or row.consumed_at is not None or row.expires_at <= utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid or expired token")
    return row


def _verification_link(raw: str) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={raw}"


def _reset_link(raw: str) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw}"


def _issue_token_pair(db: Session, user: User, family_id: str | None = None) -> dict:
    raw_refresh = secrets.token_urlsafe(32)
    row = RefreshToken(
        user_id=user.id,
        token_hash=_hash_token(raw_refresh),
        family_id=family_id or uuid.uuid4().hex,
        expires_at=utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "access_token": create_access_token({"sub": str(user.id)}),
        "refresh_token": raw_refresh,
        "token_type": "Bearer",
        "_refresh_row_id": row.id,
    }


def _public_pair(pair: dict) -> dict:
    return {k: v for k, v in pair.items() if not k.startswith("_")}


def register_v1(data: RegisterRequest, db: Session) -> User:
    email = data.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="email already exists")
    user = User(
        full_name=data.full_name,
        email=email,
        password=Hash.password_hash(data.password),
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    raw = _issue_single_use_token(
        db, EmailVerificationToken, user, timedelta(minutes=settings.EMAIL_VERIFICATION_EXPIRE_MINUTES)
    )
    send_email(
        user.email,
        "Verify your Smart Campus Compass account",
        f"Welcome to Smart Campus Compass.\nVerify your email: {_verification_link(raw)}\n",
    )
    return user


def login_v1(email: str, password: str, db: Session) -> dict:
    user = db.query(User).filter(User.email == email.lower()).first()
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="invalid email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not user or not Hash.password_verify(password, user.password):
        raise invalid
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="account is not active")
    return _public_pair(_issue_token_pair(db, user))


def refresh_v1(raw_refresh: str, db: Session) -> dict:
    row = db.query(RefreshToken).filter(RefreshToken.token_hash == _hash_token(raw_refresh)).first()
    if not row:
        raise _UNAUTHORIZED_REFRESH
    if row.revoked_at is not None:
        # Reuse of a rotated/revoked token: foul the whole family (possible theft).
        for token in db.query(RefreshToken).filter(RefreshToken.family_id == row.family_id).all():
            if token.revoked_at is None:
                token.revoked_at = utcnow()
        db.commit()
        raise _UNAUTHORIZED_REFRESH
    if row.expires_at <= utcnow():
        raise _UNAUTHORIZED_REFRESH
    user = db.query(User).filter(User.id == row.user_id).first()
    if not user or not user.is_active:
        raise _UNAUTHORIZED_REFRESH
    pair = _issue_token_pair(db, user, family_id=row.family_id)
    row.revoked_at = utcnow()
    row.replaced_by_id = pair["_refresh_row_id"]
    db.commit()
    return _public_pair(pair)


def logout_v1(raw_refresh: str, db: Session) -> None:
    row = db.query(RefreshToken).filter(RefreshToken.token_hash == _hash_token(raw_refresh)).first()
    if row and row.revoked_at is None:
        row.revoked_at = utcnow()
        db.commit()


def verify_email_v1(raw: str, db: Session) -> None:
    row = _valid_single_use_token(db, EmailVerificationToken, raw)
    user = db.query(User).filter(User.id == row.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid or expired token")
    now = utcnow()
    row.consumed_at = now
    user.email_verified_at = now
    db.commit()


def resend_verification_v1(user: User, db: Session) -> None:
    raw = _issue_single_use_token(
        db, EmailVerificationToken, user, timedelta(minutes=settings.EMAIL_VERIFICATION_EXPIRE_MINUTES)
    )
    send_email(
        user.email,
        "Verify your Smart Campus Compass account",
        f"Verify your email: {_verification_link(raw)}\n",
    )


def forgot_password_v1(email: str, db: Session) -> None:
    """Always succeeds from the caller's perspective (no account enumeration)."""
    user = db.query(User).filter(User.email == email.lower()).first()
    if not user or not user.is_active:
        return
    raw = _issue_single_use_token(
        db, PasswordResetToken, user, timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES)
    )
    send_email(
        user.email,
        "Reset your Smart Campus Compass password",
        f"Reset your password: {_reset_link(raw)}\nIf you did not request this, ignore this email.\n",
    )


def reset_password_v1(raw: str, new_password: str, db: Session) -> None:
    row = _valid_single_use_token(db, PasswordResetToken, raw)
    user = db.query(User).filter(User.id == row.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid or expired token")
    row.consumed_at = utcnow()
    user.password = Hash.password_hash(new_password)
    # A password reset must end every existing session.
    for token in db.query(RefreshToken).filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).all():
        token.revoked_at = utcnow()
    db.commit()
