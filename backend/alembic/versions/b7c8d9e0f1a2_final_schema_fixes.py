"""Final schema fixes: building table spelling, per-building floor uniqueness, location FK

Revision ID: b7c8d9e0f1a2
Revises: c13aa4b0a5d3
Create Date: 2026-12-22
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7c8d9e0f1a2'
down_revision: Union[str, Sequence[str], None] = 'c13aa4b0a5d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.rename_table('buidings', 'buildings')
    op.execute('ALTER INDEX ix_buidings_id RENAME TO ix_buildings_id')

    op.drop_constraint('floors_floor_number_key', 'floors', type_='unique')
    op.drop_constraint('floors_floor_name_key', 'floors', type_='unique')
    op.create_unique_constraint('uq_floors_building_number', 'floors', ['building_id', 'floor_number'])
    op.create_unique_constraint('uq_floors_building_name', 'floors', ['building_id', 'floor_name'])

    op.drop_constraint('rooms_id_key', 'rooms', type_='unique')
    op.create_index('ix_rooms_id', 'rooms', ['id'])

    op.alter_column('locations', 'room_id', existing_type=sa.Integer(), nullable=False)
    op.alter_column('locations', 'is_accessible', existing_type=sa.Boolean(), nullable=False)
    op.alter_column('locations', 'indoor', existing_type=sa.Boolean(), nullable=False)


def downgrade() -> None:
    op.alter_column('locations', 'indoor', existing_type=sa.Boolean(), nullable=True)
    op.alter_column('locations', 'is_accessible', existing_type=sa.Boolean(), nullable=True)
    op.alter_column('locations', 'room_id', existing_type=sa.Integer(), nullable=True)
    op.drop_index('ix_rooms_id', table_name='rooms')
    op.create_unique_constraint('rooms_id_key', 'rooms', ['id'])
    op.drop_constraint('uq_floors_building_name', 'floors', type_='unique')
    op.drop_constraint('uq_floors_building_number', 'floors', type_='unique')
    op.create_unique_constraint('floors_floor_number_key', 'floors', ['floor_number'])
    op.create_unique_constraint('floors_floor_name_key', 'floors', ['floor_name'])
    op.execute('ALTER INDEX ix_buildings_id RENAME TO ix_buidings_id')
    op.rename_table('buildings', 'buidings')
