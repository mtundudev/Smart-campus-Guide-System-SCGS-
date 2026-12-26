"""Smart Campus Compass v1 auth endpoints (Phase 2).

Legacy /Auth endpoints remain functional during migration; new clients
should use /api/v1/auth. Business logic lives in services.auth.
"""

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenPairResponse,
)
from app.schemas.user import UserResponse
from app.services.auth import (
    forgot_password_v1,
    login_v1,
    logout_v1,
    refresh_v1,
    register_v1,
    resend_verification_v1,
    reset_password_v1,
    verify_email_v1,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Auth v1"])


def _hit(key: str, request: Request | None) -> None:
    rate_limiter.hit(
        key,
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    _ = request


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.hit(
        f"v1-register:{client_ip(request)}",
        limit=max(3, settings.LOGIN_RATE_LIMIT_ATTEMPTS // 2),
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    return register_v1(data, db)


@router.post("/login", response_model=TokenPairResponse)
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    _hit(f"v1-login:{client_ip(request)}:{data.email.lower()}", request)
    return login_v1(data.email, data.password, db)


@router.post("/refresh", response_model=TokenPairResponse)
def refresh(data: RefreshRequest, request: Request, db: Session = Depends(get_db)):
    _hit(f"v1-refresh:{client_ip(request)}", request)
    return refresh_v1(data.refresh_token, db)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(data: LogoutRequest, db: Session = Depends(get_db)):
    logout_v1(data.refresh_token, db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/verify-email", response_model=MessageResponse)
def verify_email(token: str = Query(min_length=1), db: Session = Depends(get_db)):
    verify_email_v1(token, db)
    return {"detail": "email verified"}


@router.post("/verify-email/resend", response_model=MessageResponse)
def resend_verification(
    request: Request, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    _hit(f"v1-resend-verification:{client_ip(request)}:{current_user.id}", request)
    resend_verification_v1(current_user, db)
    return {"detail": "verification email requested"}


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(data: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    _hit(f"v1-forgot:{client_ip(request)}:{data.email.lower()}", request)
    forgot_password_v1(data.email, db)
    # Identical response whether or not the account exists.
    return {"detail": "if an account exists for that email, a reset link has been sent"}


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(data: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    _hit(f"v1-reset:{client_ip(request)}", request)
    reset_password_v1(data.token, data.new_password, db)
    return {"detail": "password updated"}


@router.get("/me", response_model=UserResponse)
def my_profile(current_user: User = Depends(get_current_user)):
    return current_user
