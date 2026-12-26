"""Compass Phase 1 foundation: enable PostGIS extension

Revision ID: e5f6a7b8c9d0
Revises: c8d9e0f1a2b3
Create Date: 2026-12-25

PostGIS is required by the Smart Campus Compass multi-campus schema
(geometry columns arrive in Phases 3-4). This migration only enables the
extension on PostgreSQL/PostGIS servers; it is intentionally a no-op on
other dialects (e.g. SQLite used by the pytest suite) so local tests and
non-PostGIS dev databases keep working.
"""

from typing import Sequence, Union

from alembic import op


revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = "c8d9e0f1a2b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP EXTENSION IF EXISTS postgis")
