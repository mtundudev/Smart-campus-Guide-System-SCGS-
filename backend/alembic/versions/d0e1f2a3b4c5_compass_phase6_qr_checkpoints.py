"""Compass Phase 6: qr_checkpoints

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d0e1f2a3b4c5"
down_revision: Union[str, Sequence[str], None] = "c9d0e1f2a3b4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "qr_checkpoints",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("node_id", sa.Integer(), sa.ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("token_hash", sa.String(length=64), nullable=False, unique=True),
        sa.Column("status", sa.Enum("ACTIVE", "REVOKED", name="qr_checkpoint_status_enum"), nullable=False, server_default="ACTIVE"),
        sa.Column("last_scanned_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_qr_checkpoints_node_id", "qr_checkpoints", ["node_id"])
    op.create_index("ix_qr_checkpoints_token_hash", "qr_checkpoints", ["token_hash"], unique=True)


def downgrade() -> None:
    op.drop_table("qr_checkpoints")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS qr_checkpoint_status_enum")
