"""Compass Phase 4: campus-scoped buildings, room classifications/positions

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b8c9d0e1f2a3"
down_revision: Union[str, Sequence[str], None] = "a7b8c9d0e1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("buildings", sa.Column("campus_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_buildings_campus_id", "buildings", "campuses", ["campus_id"], ["id"], ondelete="CASCADE")
    op.create_index("ix_buildings_campus_id", "buildings", ["campus_id"])
    op.add_column("buildings", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("buildings", sa.Column("longitude", sa.Float(), nullable=True))
    op.create_index("ix_buildings_latitude", "buildings", ["latitude"])
    op.create_index("ix_buildings_longitude", "buildings", ["longitude"])
    # Backfill legacy buildings to the first campus if one has been seeded.
    op.execute("UPDATE buildings SET campus_id = (SELECT MIN(id) FROM campuses) WHERE campus_id IS NULL")

    op.add_column("rooms", sa.Column("description", sa.String(), nullable=True))
    # ALTER TABLE ADD COLUMN does not auto-create a new enum type on PostgreSQL;
    # create it explicitly first (no-op on other dialects / if already present).
    access_classification_enum = sa.Enum(
        "PUBLIC", "STUDENT_STAFF", "STAFF_ONLY", "RESTRICTED", name="access_classification_enum"
    )
    if op.get_bind().dialect.name == "postgresql":
        access_classification_enum.create(op.get_bind(), checkfirst=True)
    op.add_column(
        "rooms",
        sa.Column(
            "access_classification",
            access_classification_enum,
            server_default="PUBLIC",
            nullable=False,
        ),
    )
    op.create_index("ix_rooms_access_classification", "rooms", ["access_classification"])
    op.add_column("rooms", sa.Column("plan_x", sa.Float(), nullable=True))
    op.add_column("rooms", sa.Column("plan_y", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("rooms", "plan_y")
    op.drop_column("rooms", "plan_x")
    op.drop_index("ix_rooms_access_classification", table_name="rooms")
    op.drop_column("rooms", "access_classification")
    op.drop_column("rooms", "description")
    op.drop_index("ix_buildings_longitude", table_name="buildings")
    op.drop_index("ix_buildings_latitude", table_name="buildings")
    op.drop_index("ix_buildings_campus_id", table_name="buildings")
    op.drop_constraint("fk_buildings_campus_id", "buildings", type_="foreignkey")
    op.drop_column("buildings", "longitude")
    op.drop_column("buildings", "latitude")
    op.drop_column("buildings", "campus_id")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS access_classification_enum")
