"""Reliability schema fixes: timestamps non-null, location coordinates required

Revision ID: c8d9e0f1a2b3
Revises: b7c8d9e0f1a2
Create Date: 2026-12-23
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c8d9e0f1a2b3"
down_revision: Union[str, Sequence[str], None] = "b7c8d9e0f1a2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Fill any null timestamps before setting NOT NULL.
    for table in ["audits", "buildings", "floors", "locations", "rooms", "routes", "students", "users"]:
        op.execute(f"UPDATE {table} SET created_at = NOW() WHERE created_at IS NULL")
        op.execute(f"UPDATE {table} SET updated_at = NOW() WHERE updated_at IS NULL")
        op.alter_column(table, "created_at", existing_type=sa.DateTime(), nullable=False)
        op.alter_column(table, "updated_at", existing_type=sa.DateTime(), nullable=False)

    # Location coordinates are required for map/navigation.
    op.execute("UPDATE locations SET latitude = 0 WHERE latitude IS NULL")
    op.execute("UPDATE locations SET longitude = 0 WHERE longitude IS NULL")
    op.alter_column("locations", "latitude", existing_type=sa.Float(), nullable=False)
    op.alter_column("locations", "longitude", existing_type=sa.Float(), nullable=False)


def downgrade() -> None:
    op.alter_column("locations", "longitude", existing_type=sa.Float(), nullable=True)
    op.alter_column("locations", "latitude", existing_type=sa.Float(), nullable=True)

    for table in ["users", "students", "routes", "rooms", "locations", "floors", "buildings", "audits"]:
        op.alter_column(table, "updated_at", existing_type=sa.DateTime(), nullable=True)
        op.alter_column(table, "created_at", existing_type=sa.DateTime(), nullable=True)
