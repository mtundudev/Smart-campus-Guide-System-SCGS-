from fastapi import APIRouter, Depends, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.user import TokenResponse, UserRegister, UserResponse
from app.services.auth import loginuser, registeruser

router = APIRouter(prefix="/Auth", tags=["Authentication"])


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED, summary="Register a new user")
def register(data: UserRegister, request: Request, db: Session = Depends(get_db)):
    rate_limiter.hit(
        f"register:{client_ip(request)}",
        limit=max(3, settings.LOGIN_RATE_LIMIT_ATTEMPTS // 2),
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    return registeruser(data, db)


@router.post("/login", response_model=TokenResponse)
def login(data: OAuth2PasswordRequestForm = Depends(), request: Request = None, db: Session = Depends(get_db)):
    ip = client_ip(request) if request else "unknown"
    rate_limiter.hit(
        f"login:{ip}:{data.username.lower()}",
        limit=settings.LOGIN_RATE_LIMIT_ATTEMPTS,
        window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    )
    return loginuser(data.username, data.password, db)


@router.get("/me", response_model=UserResponse)
def my_profile(current_user: User = Depends(get_current_user)):
    return current_user
