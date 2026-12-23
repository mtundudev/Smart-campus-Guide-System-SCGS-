from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class Location(Base):
    __tablename__ = "locations"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id", ondelete="CASCADE"), unique=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    is_accessible = Column(Boolean, default=True, nullable=False)
    indoor = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    room = relationship("Room", back_populates="location")
    route_from = relationship("Route", back_populates="start_location", foreign_keys="Route.start_location_id", cascade="all, delete-orphan")
    route_to = relationship("Route", back_populates="end_location", foreign_keys="Route.end_location_id", cascade="all, delete-orphan")
