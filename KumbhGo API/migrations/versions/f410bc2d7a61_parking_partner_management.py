"""add partner parking facility profile, category capacity and pricing

Revision ID: f410bc2d7a61
Revises: ad8f6c710e92
Create Date: 2026-10-17

"""

from alembic import op
import sqlalchemy as sa


revision = "f410bc2d7a61"
down_revision = "ad8f6c710e92"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("parking") as batch_op:
        batch_op.add_column(sa.Column("facility_type", sa.String(length=30), nullable=True))
        batch_op.add_column(sa.Column("description", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("area", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("city", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("pincode", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("phone", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("contact_person", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("vehicle_capacities", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("available_by_vehicle", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("pricing", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("photos", sa.JSON(), nullable=True))


def downgrade():
    with op.batch_alter_table("parking") as batch_op:
        batch_op.drop_column("photos")
        batch_op.drop_column("pricing")
        batch_op.drop_column("available_by_vehicle")
        batch_op.drop_column("vehicle_capacities")
        batch_op.drop_column("contact_person")
        batch_op.drop_column("phone")
        batch_op.drop_column("pincode")
        batch_op.drop_column("city")
        batch_op.drop_column("area")
        batch_op.drop_column("description")
        batch_op.drop_column("facility_type")
