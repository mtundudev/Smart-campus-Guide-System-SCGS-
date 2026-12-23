"""Initial baseline schema (pre-existing tables assumed by later migrations)

Revision ID: a1b2c3d4e5f6
Revises:
Create Date: 2026-12-22

This reproduces the original schema that the later typo-fix migrations were
generated against, so a fresh database can run the full migration chain.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('full_name', sa.String(), nullable=False),
        sa.Column('password', sa.String(), nullable=False, index=True),
        sa.Column('email', sa.String(), nullable=False, unique=True, index=True),
        sa.Column('role', sa.Enum('ADMIN', 'STAFF', 'STUDENT', 'VISITOR', name='user_role_enum'), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_table(
        'students',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, unique=True),
        sa.Column('student_number', sa.String(), nullable=False, unique=True),
        sa.Column('year_of_study', sa.Integer(), nullable=False),
        sa.Column('department', sa.String(), nullable=False),
        sa.Column('program', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_table(
        'audits',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('action', sa.String(), nullable=False),
        sa.Column('resource', sa.String(), nullable=False),
        sa.Column('ip_address', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_table(
        'buidings',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('name', sa.String(), nullable=True),
        sa.Column('code', sa.String(), nullable=False),
        sa.Column('description', sa.String(length=255), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.UniqueConstraint('code', name='buidings_code_key'),
    )
    op.create_table(
        'floors',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('buiding_id', sa.Integer(), sa.ForeignKey('buidings.id', ondelete='CASCADE'), nullable=False),
        sa.Column('floor_number', sa.Integer(), nullable=True),
        sa.Column('floor_name', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_table(
        'rooms',
        sa.Column('id', sa.Integer(), primary_key=True, unique=True),
        sa.Column('floor_id', sa.Integer(), sa.ForeignKey('floors.id', ondelete='CASCADE'), nullable=False),
        sa.Column('room_name', sa.String(), nullable=False),
        sa.Column('room_number', sa.Integer(), nullable=True),
        sa.Column('room_type', sa.String(), nullable=False),
        sa.Column('capacity', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.UniqueConstraint('id'),
    )
    op.create_table(
        'locations',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('room_id', sa.Integer(), sa.ForeignKey('rooms.id', ondelete='CASCADE'), nullable=True, unique=True),
        sa.Column('latitude', sa.Float(), nullable=True),
        sa.Column('longtide', sa.Float(), nullable=True),
        sa.Column('is_accessible', sa.Boolean(), nullable=True),
        sa.Column('indoor', sa.Boolean(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_table(
        'routes',
        sa.Column('id', sa.Integer(), primary_key=True, index=True),
        sa.Column('start_location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('end_location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('distance', sa.Float(), nullable=False),
        sa.Column('estimated_time', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
    )
    op.create_unique_constraint('rooms_id_key', 'rooms', ['id'])


def downgrade() -> None:
    for table in ('routes', 'locations', 'rooms', 'floors', 'buidings', 'audits', 'students', 'users'):
        op.drop_table(table)
    op.execute('DROP TYPE IF EXISTS user_role_enum')
