from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.user import User


def showuser(db: Session, *, limit: int = 50, offset: int = 0) -> list[User]:
    return db.query(User).order_by(User.id).offset(offset).limit(limit).all()


def deleteuser(id: int, db: Session) -> dict:
    user = db.query(User).filter(User.id == id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="user not found")
    db.delete(user)
    db.commit()
    return {"message": "user deleted successfully"}
