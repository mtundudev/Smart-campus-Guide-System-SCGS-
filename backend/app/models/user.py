import enum

from sqlalchemy import Boolean, Column, DateTime, Enum, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class RoleEnum(str, enum.Enum):
    admin = "ADMIN"
    staff = "STAFF"
    student = "STUDENT"
    visitor = "VISITOR"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    password = Column(String, nullable=False, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    role = Column(
        Enum(RoleEnum, name="user_role_enum", values_callable=lambda enum_cls: [member.value for member in enum_cls]),
        default=RoleEnum.student,
        nullable=False,
    )
    is_active = Column(Boolean, default=True, nullable=False)
    profile_picture = Column(String)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    student = relationship("Student", back_populates="user", uselist=False, cascade="all, delete-orphan")
    audit = relationship("AuditLog", back_populates="user", cascade="all, delete-orphan")
