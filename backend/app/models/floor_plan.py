"""Phase 5 floor-plan and navigation-graph models."""

import enum

from sqlalchemy import Boolean, Column, DateTime, Enum, Float, ForeignKey, Integer, String, UniqueConstraint

from app.core.database import Base
from app.models._timestamps import utcnow


class FloorPlanFileType(str, enum.Enum):
    png = "PNG"
    jpg = "JPG"
    pdf = "PDF"


class FloorPlan(Base):
    __tablename__ = "floor_plans"

    id = Column(Integer, primary_key=True, index=True)
    floor_id = Column(Integer, ForeignKey("floors.id", ondelete="CASCADE"), nullable=False, index=True)
    file_type = Column(
        Enum(FloorPlanFileType, name="floor_plan_file_type_enum", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )
    # Displayable image (the upload itself for PNG/JPG, rendered PNG for PDF).
    file_path = Column(String, nullable=False)
    # Original upload, retained for PDFs (rendered PNG is in file_path).
    source_path = Column(String, nullable=True)
    width_px = Column(Integer, nullable=False)
    height_px = Column(Integer, nullable=False)
    page_count = Column(Integer, nullable=True)
    version = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class NavigationNodeType(str, enum.Enum):
    room = "ROOM"
    corridor = "CORRIDOR"
    entrance = "ENTRANCE"
    stairs = "STAIRS"
    elevator = "ELEVATOR"
    qr = "QR"


class NavigationNode(Base):
    __tablename__ = "navigation_nodes"

    id = Column(Integer, primary_key=True, index=True)
    floor_id = Column(Integer, ForeignKey("floors.id", ondelete="CASCADE"), nullable=False, index=True)
    node_type = Column(
        Enum(NavigationNodeType, name="navigation_node_type_enum", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )
    room_id = Column(Integer, ForeignKey("rooms.id", ondelete="CASCADE"), nullable=True, index=True)
    # Normalized floor-plan coordinates (0..1).
    x = Column(Float, nullable=False)
    y = Column(Float, nullable=False)
    label = Column(String, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)


class NavigationEdge(Base):
    __tablename__ = "navigation_edges"
    __table_args__ = (UniqueConstraint("from_node_id", "to_node_id", name="uq_edge_ordered_pair"),)

    id = Column(Integer, primary_key=True, index=True)
    from_node_id = Column(Integer, ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False, index=True)
    to_node_id = Column(Integer, ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False, index=True)
    # Admin-configured walking distance in metres (plan scale is not assumed).
    distance_m = Column(Float, nullable=False)
    is_accessible = Column(Boolean, nullable=False, default=True)
    is_bidirectional = Column(Boolean, nullable=False, default=True)
    # True when the edge transitions floors via stairs (vs elevator/other).
    requires_stairs = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)
