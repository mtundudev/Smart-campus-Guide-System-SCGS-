"""Phase 6 QR checkpoint model. Only the token hash is ever stored."""

import enum

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, String

from app.core.database import Base
from app.models._timestamps import utcnow


class QRCheckpointStatus(str, enum.Enum):
    active = "ACTIVE"
    revoked = "REVOKED"


class QRCheckpoint(Base):
    __tablename__ = "qr_checkpoints"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(Integer, ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    status = Column(
        Enum(QRCheckpointStatus, name="qr_checkpoint_status_enum", values_callable=lambda e: [m.value for m in e]),
        default=QRCheckpointStatus.active,
        nullable=False,
    )
    last_scanned_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)
