from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class Route(Base):
    __tablename__ = "routes"

    id = Column(Integer, primary_key=True, index=True)
    start_location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False)
    end_location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False)
    distance = Column(Float, nullable=False)
    estimated_time = Column(Integer, nullable=False)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    start_location = relationship("Location", back_populates="route_from", foreign_keys=[start_location_id])
    end_location = relationship("Location", back_populates="route_to", foreign_keys=[end_location_id])
