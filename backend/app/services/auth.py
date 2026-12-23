from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import Hash, create_access_token
from app.models.user import RoleEnum, User
from app.schemas.user import UserRegister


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
