"""Phase 3 tenancy models: University -> Campus -> CampusMembership.

A user's permissions are evaluated per campus through CampusMembership,
never from the legacy global users.role alone (see services.tenancy).
"""

import enum

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class UniversityStatus(str, enum.Enum):
    active = "ACTIVE"
    inactive = "INACTIVE"


class MembershipRole(str, enum.Enum):
    campus_admin = "CAMPUS_ADMIN"
    student = "STUDENT"
    staff = "STAFF"
    visitor = "VISITOR"


class MembershipStatus(str, enum.Enum):
    pending = "PENDING"
    approved = "APPROVED"
    rejected = "REJECTED"
    suspended = "SUSPENDED"


class University(Base):
    __tablename__ = "universities"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, unique=True)
    short_name = Column(String, nullable=False, unique=True)
    country = Column(String, nullable=False)
    region = Column(String, nullable=True)
    website = Column(String, nullable=True)
    status = Column(
        Enum(UniversityStatus, name="university_status_enum", values_callable=lambda e: [m.value for m in e]),
        default=UniversityStatus.active,
        nullable=False,
    )
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    campuses = relationship("Campus", back_populates="university", cascade="all, delete-orphan")


class Campus(Base):
    __tablename__ = "campuses"
    __table_args__ = (UniqueConstraint("university_id", "name", name="uq_campus_university_name"),)

    id = Column(Integer, primary_key=True, index=True)
    university_id = Column(Integer, ForeignKey("universities.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    address = Column(String, nullable=True)
    # Float coordinates for now; PostGIS geometry columns land in Phase 4.
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    university = relationship("University", back_populates="campuses")
    memberships = relationship("CampusMembership", back_populates="campus", cascade="all, delete-orphan")


class CampusMembership(Base):
    __tablename__ = "campus_memberships"
    __table_args__ = (UniqueConstraint("user_id", "campus_id", name="uq_membership_user_campus"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    campus_id = Column(Integer, ForeignKey("campuses.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(
        Enum(MembershipRole, name="membership_role_enum", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )
    status = Column(
        Enum(MembershipStatus, name="membership_status_enum", values_callable=lambda e: [m.value for m in e]),
        default=MembershipStatus.pending,
        nullable=False,
    )
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", backref="campus_memberships")
    campus = relationship("Campus", back_populates="memberships")
