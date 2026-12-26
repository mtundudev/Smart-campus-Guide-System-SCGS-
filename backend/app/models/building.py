from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.models._timestamps import utcnow


class Building(Base):
    __tablename__ = "buildings"

    id = Column(Integer, primary_key=True, index=True)
    # Phase 4: tenant ownership. Nullable only for pre-Phase-4 legacy rows
    # (backfilled to the first campus by migration); v1 API always sets it.
    campus_id = Column(Integer, ForeignKey("campuses.id", ondelete="CASCADE"), nullable=True, index=True)
    building_name = Column(String, nullable=True, unique=True)
    building_code = Column(String, nullable=False, unique=True)
    description = Column(String(255), nullable=False)
    # Outdoor position (PostGIS geometry column deferred to Phase 7; the
    # extension itself is enabled since Phase 1).
    latitude = Column(Float, nullable=True, index=True)
    longitude = Column(Float, nullable=True, index=True)

    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    campus = relationship("Campus", backref="buildings")
    floor = relationship("Floor", back_populates="building", cascade="all, delete-orphan")
