"""Compass Phase 5: floor_plans, navigation_nodes, navigation_edges

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2026-12-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c9d0e1f2a3b4"
down_revision: Union[str, Sequence[str], None] = "b8c9d0e1f2a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "floor_plans",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("floor_id", sa.Integer(), sa.ForeignKey("floors.id", ondelete="CASCADE"), nullable=False),
        sa.Column("file_type", sa.Enum("PNG", "JPG", "PDF", name="floor_plan_file_type_enum"), nullable=False),
        sa.Column("file_path", sa.String(), nullable=False),
        sa.Column("source_path", sa.String(), nullable=True),
        sa.Column("width_px", sa.Integer(), nullable=False),
        sa.Column("height_px", sa.Integer(), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_floor_plans_floor_id", "floor_plans", ["floor_id"])

    op.create_table(
        "navigation_nodes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("floor_id", sa.Integer(), sa.ForeignKey("floors.id", ondelete="CASCADE"), nullable=False),
        sa.Column(
            "node_type",
            sa.Enum("ROOM", "CORRIDOR", "ENTRANCE", "STAIRS", "ELEVATOR", "QR", name="navigation_node_type_enum"),
            nullable=False,
        ),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=True),
        sa.Column("x", sa.Float(), nullable=False),
        sa.Column("y", sa.Float(), nullable=False),
        sa.Column("label", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_navigation_nodes_floor_id", "navigation_nodes", ["floor_id"])
    op.create_index("ix_navigation_nodes_room_id", "navigation_nodes", ["room_id"])

    op.create_table(
        "navigation_edges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("from_node_id", sa.Integer(), sa.ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("to_node_id", sa.Integer(), sa.ForeignKey("navigation_nodes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("distance_m", sa.Float(), nullable=False),
        sa.Column("is_accessible", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_bidirectional", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("requires_stairs", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("from_node_id", "to_node_id", name="uq_edge_ordered_pair"),
    )
    op.create_index("ix_navigation_edges_from_node_id", "navigation_edges", ["from_node_id"])
    op.create_index("ix_navigation_edges_to_node_id", "navigation_edges", ["to_node_id"])


def downgrade() -> None:
    op.drop_table("navigation_edges")
    op.drop_table("navigation_nodes")
    op.drop_table("floor_plans")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS navigation_node_type_enum")
        op.execute("DROP TYPE IF EXISTS floor_plan_file_type_enum")
