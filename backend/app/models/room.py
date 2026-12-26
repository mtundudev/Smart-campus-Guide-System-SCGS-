import enum

from sqlalchemy import Column, DateTime, Enum, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class AccessClassification(str, enum.Enum):
    """Location access classification (Spec §8), enforced server-side."""

    public = "PUBLIC"
    student_staff = "STUDENT_STAFF"
    staff_only = "STAFF_ONLY"
    restricted = "RESTRICTED"


class Room(Base):
    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True, index=True)
    floor_id = Column(Integer, ForeignKey("floors.id", ondelete="CASCADE"), nullable=True)
    room_name = Column(String, nullable=False, unique=True)
    room_number = Column(Integer, nullable=False)
    room_type = Column(String, nullable=False)
    capacity = Column(Integer, nullable=True)
    description = Column(String, nullable=True)
    access_classification = Column(
        Enum(AccessClassification, name="access_classification_enum", values_callable=lambda e: [m.value for m in e]),
        default=AccessClassification.public,
        nullable=False,
        index=True,
    )
    # Normalized floor-plan position (0..1), configured in Phase 5.
    plan_x = Column(Float, nullable=True)
    plan_y = Column(Float, nullable=True)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    floor = relationship("Floor", back_populates="room")
    location = relationship("Location", back_populates="room", cascade="all, delete-orphan", uselist=False)
