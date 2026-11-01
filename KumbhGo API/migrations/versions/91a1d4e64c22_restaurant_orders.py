"""persist customer restaurant pickup orders

Revision ID: 91a1d4e64c22
Revises: e35a9d42bc10
Create Date: 2026-10-28

"""

from alembic import op
import sqlalchemy as sa


revision = "91a1d4e64c22"
down_revision = "e35a9d42bc10"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "restaurant_order",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("restaurant_id", sa.String(length=36), nullable=False),
        sa.Column("customer_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("fulfillment_type", sa.String(length=20), nullable=False),
        sa.Column("payment_method", sa.String(length=30), nullable=False),
        sa.Column("payment_status", sa.String(length=20), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("total_rupees", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=100), nullable=False),
        sa.Column("request_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled', 'rejected')",
            name="ck_restaurant_order_status",
        ),
        sa.CheckConstraint(
            "fulfillment_type = 'pickup'",
            name="ck_restaurant_order_fulfillment",
        ),
        sa.CheckConstraint(
            "payment_method = 'pay_at_restaurant'",
            name="ck_restaurant_order_payment_method",
        ),
        sa.CheckConstraint(
            "payment_status = 'unpaid'",
            name="ck_restaurant_order_payment_status",
        ),
        sa.CheckConstraint("currency = 'INR'", name="ck_restaurant_order_currency"),
        sa.CheckConstraint("total_rupees >= 0", name="ck_restaurant_order_total"),
        sa.CheckConstraint(
            "length(request_hash) = 64",
            name="ck_restaurant_order_request_hash",
        ),
        sa.ForeignKeyConstraint(["customer_id"], ["user.id"]),
        sa.ForeignKeyConstraint(["restaurant_id"], ["restaurant.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "customer_id",
            "idempotency_key",
            name="uq_restaurant_order_idempotency",
        ),
    )
    op.create_index(
        "ix_restaurant_order_customer_id",
        "restaurant_order",
        ["customer_id"],
    )
    op.create_index(
        "ix_restaurant_order_restaurant_id",
        "restaurant_order",
        ["restaurant_id"],
    )
    op.create_index(
        "ix_restaurant_order_restaurant_created",
        "restaurant_order",
        ["restaurant_id", "created_at"],
    )
    op.create_index(
        "ix_restaurant_order_customer_created",
        "restaurant_order",
        ["customer_id", "created_at"],
    )
    op.create_table(
        "restaurant_order_item",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("order_id", sa.String(length=36), nullable=False),
        sa.Column("menu_item_id", sa.String(length=36), nullable=True),
        sa.Column("name_snapshot", sa.String(length=160), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price_rupees", sa.Integer(), nullable=False),
        sa.Column("line_total_rupees", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "quantity BETWEEN 1 AND 20",
            name="ck_restaurant_order_item_quantity",
        ),
        sa.CheckConstraint(
            "unit_price_rupees >= 0",
            name="ck_restaurant_order_item_price",
        ),
        sa.CheckConstraint(
            "line_total_rupees >= 0",
            name="ck_restaurant_order_item_total",
        ),
        sa.CheckConstraint("position >= 0", name="ck_restaurant_order_item_position"),
        sa.CheckConstraint(
            "line_total_rupees = quantity * unit_price_rupees",
            name="ck_restaurant_order_item_line_total",
        ),
        sa.ForeignKeyConstraint(
            ["menu_item_id"], ["menu_item.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(["order_id"], ["restaurant_order.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_restaurant_order_item_order_id",
        "restaurant_order_item",
        ["order_id"],
    )


def downgrade():
    op.drop_index("ix_restaurant_order_item_order_id", table_name="restaurant_order_item")
    op.drop_table("restaurant_order_item")
    op.drop_index("ix_restaurant_order_customer_created", table_name="restaurant_order")
    op.drop_index("ix_restaurant_order_restaurant_created", table_name="restaurant_order")
    op.drop_index("ix_restaurant_order_restaurant_id", table_name="restaurant_order")
    op.drop_index("ix_restaurant_order_customer_id", table_name="restaurant_order")
    op.drop_table("restaurant_order")
