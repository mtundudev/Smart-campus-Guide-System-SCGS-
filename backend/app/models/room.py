from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class Room(Base):
    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True, index=True)
    floor_id = Column(Integer, ForeignKey("floors.id", ondelete="CASCADE"), nullable=True)
    room_name = Column(String, nullable=False, unique=True)
    room_number = Column(Integer, nullable=False)
    room_type = Column(String, nullable=False)
    capacity = Column(Integer, nullable=True)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    floor = relationship("Floor", back_populates="room")
    location = relationship("Location", back_populates="room", cascade="all, delete-orphan", uselist=False)
