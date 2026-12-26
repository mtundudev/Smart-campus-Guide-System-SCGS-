"""Compass Phase 3: universities, campuses, campus_memberships, is_super_admin

Revision ID: a7b8c9d0e1f2
Revises: f6a7b8c9d0e1
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a7b8c9d0e1f2"
down_revision: Union[str, Sequence[str], None] = "f6a7b8c9d0e1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _enum(name: str, values: list[str]) -> sa.Enum:
    return sa.Enum(*values, name=name)


def upgrade() -> None:
    op.add_column("users", sa.Column("is_super_admin", sa.Boolean(), server_default=sa.false(), nullable=False))
    # Backfill: legacy global ADMIN accounts become platform super admins.
    dialect = op.get_bind().dialect.name
    true_val = "TRUE" if dialect == "postgresql" else "1"
    op.execute(f"UPDATE users SET is_super_admin = {true_val} WHERE role = 'ADMIN'")

    op.create_table(
        "universities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False, unique=True),
        sa.Column("short_name", sa.String(), nullable=False, unique=True),
        sa.Column("country", sa.String(), nullable=False),
        sa.Column("region", sa.String(), nullable=True),
        sa.Column("website", sa.String(), nullable=True),
        sa.Column("status", _enum("university_status_enum", ["ACTIVE", "INACTIVE"]), nullable=False, server_default="ACTIVE"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )

    op.create_table(
        "campuses",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("university_id", sa.Integer(), sa.ForeignKey("universities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("university_id", "name", name="uq_campus_university_name"),
    )
    op.create_index("ix_campuses_university_id", "campuses", ["university_id"])

    op.create_table(
        "campus_memberships",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("campus_id", sa.Integer(), sa.ForeignKey("campuses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", _enum("membership_role_enum", ["CAMPUS_ADMIN", "STUDENT", "STAFF", "VISITOR"]), nullable=False),
        sa.Column("status", _enum("membership_status_enum", ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]), nullable=False, server_default="PENDING"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("user_id", "campus_id", name="uq_membership_user_campus"),
    )
    op.create_index("ix_campus_memberships_user_id", "campus_memberships", ["user_id"])
    op.create_index("ix_campus_memberships_campus_id", "campus_memberships", ["campus_id"])


def downgrade() -> None:
    op.drop_table("campus_memberships")
    op.drop_table("campuses")
    op.drop_table("universities")
    op.drop_column("users", "is_super_admin")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS membership_status_enum")
        op.execute("DROP TYPE IF EXISTS membership_role_enum")
        op.execute("DROP TYPE IF EXISTS university_status_enum")
