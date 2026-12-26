"""Compass Phase 9: favorites, search_histories, navigation_histories

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f2a3b4c5d6e7"
down_revision: Union[str, Sequence[str], None] = "e1f2a3b4c5d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "favorites",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("user_id", "room_id", name="uq_favorite_user_room"),
    )
    op.create_index("ix_favorites_user_id", "favorites", ["user_id"])
    op.create_index("ix_favorites_room_id", "favorites", ["room_id"])

    op.create_table(
        "search_histories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campus_id", sa.Integer(), sa.ForeignKey("campuses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("query", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_search_histories_user_id", "search_histories", ["user_id"])
    op.create_index("ix_search_histories_campus_id", "search_histories", ["campus_id"])

    op.create_table(
        "navigation_histories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campus_id", sa.Integer(), sa.ForeignKey("campuses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.Enum("INDOOR", "OUTDOOR", name="navigation_kind_enum"), nullable=False),
        sa.Column("detail", sa.String(), nullable=True),
        sa.Column("distance_m", sa.Float(), nullable=True),
        sa.Column("duration_seconds", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_navigation_histories_user_id", "navigation_histories", ["user_id"])
    op.create_index("ix_navigation_histories_campus_id", "navigation_histories", ["campus_id"])


def downgrade() -> None:
    op.drop_table("navigation_histories")
    op.drop_table("search_histories")
    op.drop_table("favorites")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS navigation_kind_enum")
