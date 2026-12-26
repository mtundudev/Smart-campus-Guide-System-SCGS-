"""Compass Phase 8: pg_trgm extension + GIN trigram indexes for search

Revision ID: e1f2a3b4c5d6
Revises: d0e1f2a3b4c5
Create Date: 2026-12-25

PostgreSQL-only (no-op on SQLite/dev dialects): enables typo-tolerant
similarity() ranking used by services.search on PostgreSQL.
"""

from typing import Sequence, Union

from alembic import op


revision: str = "e1f2a3b4c5d6"
down_revision: Union[str, Sequence[str], None] = "d0e1f2a3b4c5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        op.execute("CREATE INDEX IF NOT EXISTS ix_rooms_room_name_trgm ON rooms USING GIN (room_name gin_trgm_ops)")
        op.execute("CREATE INDEX IF NOT EXISTS ix_buildings_building_name_trgm ON buildings USING GIN (building_name gin_trgm_ops)")


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_buildings_building_name_trgm")
        op.execute("DROP INDEX IF EXISTS ix_rooms_room_name_trgm")
