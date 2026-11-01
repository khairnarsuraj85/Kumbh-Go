"""add partner hotel and restaurant management fields

Revision ID: ad8f6c710e92
Revises: e301601ae919
Create Date: 2026-10-04

"""

from alembic import op
import sqlalchemy as sa


revision = "ad8f6c710e92"
down_revision = "e301601ae919"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("restaurant") as batch_op:
        batch_op.add_column(sa.Column("area", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("city", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("pincode", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("cuisines", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("seating_capacity", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("is_open", sa.Boolean(), nullable=False, server_default=sa.true())
        )

    with op.batch_alter_table("hotel") as batch_op:
        batch_op.add_column(sa.Column("area", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("city", sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column("pincode", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("phone", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("check_in", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("check_out", sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column("amenities", sa.JSON(), nullable=True))

    with op.batch_alter_table("room") as batch_op:
        batch_op.add_column(sa.Column("description", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("beds", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("bed_type", sa.String(length=30), nullable=True))
        batch_op.add_column(sa.Column("amenities", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("images", sa.JSON(), nullable=True))

    op.create_table(
        "menu_category",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("restaurant_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurant.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_menu_category_restaurant_id", "menu_category", ["restaurant_id"])

    with op.batch_alter_table("menu_item") as batch_op:
        batch_op.add_column(sa.Column("category_id", sa.String(length=36), nullable=True))
        batch_op.add_column(
            sa.Column("food_type", sa.String(length=20), nullable=False, server_default="OTHER")
        )
        batch_op.add_column(sa.Column("image", sa.String(length=500), nullable=True))
        batch_op.create_foreign_key(
            "fk_menu_item_category_id_menu_category", "menu_category", ["category_id"], ["id"]
        )


def downgrade():
    with op.batch_alter_table("menu_item") as batch_op:
        batch_op.drop_constraint("fk_menu_item_category_id_menu_category", type_="foreignkey")
        batch_op.drop_column("image")
        batch_op.drop_column("food_type")
        batch_op.drop_column("category_id")
    op.drop_index("ix_menu_category_restaurant_id", table_name="menu_category")
    op.drop_table("menu_category")
    with op.batch_alter_table("room") as batch_op:
        batch_op.drop_column("images")
        batch_op.drop_column("amenities")
        batch_op.drop_column("bed_type")
        batch_op.drop_column("beds")
        batch_op.drop_column("description")
    with op.batch_alter_table("hotel") as batch_op:
        batch_op.drop_column("amenities")
        batch_op.drop_column("check_out")
        batch_op.drop_column("check_in")
        batch_op.drop_column("phone")
        batch_op.drop_column("pincode")
        batch_op.drop_column("city")
        batch_op.drop_column("area")
    with op.batch_alter_table("restaurant") as batch_op:
        batch_op.drop_column("is_open")
        batch_op.drop_column("seating_capacity")
        batch_op.drop_column("cuisines")
        batch_op.drop_column("pincode")
        batch_op.drop_column("city")
        batch_op.drop_column("area")
