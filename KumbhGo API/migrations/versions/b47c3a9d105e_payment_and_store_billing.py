"""add restaurant Razorpay and store subscription billing records

Revision ID: b47c3a9d105e
Revises: 91a1d4e64c22
Create Date: 2026-10-28

"""

from alembic import op
import sqlalchemy as sa


revision = "b47c3a9d105e"
down_revision = "91a1d4e64c22"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("restaurant_order") as batch:
        batch.drop_constraint("ck_restaurant_order_payment_method", type_="check")
        batch.drop_constraint("ck_restaurant_order_payment_status", type_="check")
        batch.create_check_constraint(
            "ck_restaurant_order_payment_method",
            "payment_method IN ('pay_at_restaurant', 'razorpay')",
        )
        batch.create_check_constraint(
            "ck_restaurant_order_payment_status",
            "payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'unknown', 'refund_pending', 'refund_failed', 'refunded')",
        )

    with op.batch_alter_table("partner_profile") as batch:
        batch.add_column(sa.Column("razorpay_account_id", sa.String(length=40), nullable=True))

    op.create_table(
        "payment_transaction",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("restaurant_order_id", sa.String(length=36), sa.ForeignKey("restaurant_order.id"), nullable=False),
        sa.Column("customer_id", sa.String(length=36), sa.ForeignKey("user.id"), nullable=False),
        sa.Column("provider_order_id", sa.String(length=80), nullable=True, unique=True),
        sa.Column("provider_payment_id", sa.String(length=80), nullable=True, unique=True),
        sa.Column("provider_refund_id", sa.String(length=80), nullable=True, unique=True),
        sa.Column("refund_idempotency_key", sa.String(length=36), nullable=False, unique=True),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount_minor > 0", name="ck_payment_transaction_amount"),
        sa.CheckConstraint("currency = 'INR'", name="ck_payment_transaction_currency"),
        sa.CheckConstraint("status IN ('created', 'pending', 'captured', 'failed', 'unknown', 'refund_pending', 'refund_failed', 'refunded')", name="ck_payment_transaction_status"),
    )
    op.create_index("ix_payment_transaction_restaurant_order_id", "payment_transaction", ["restaurant_order_id"])
    op.create_index("ix_payment_transaction_customer_id", "payment_transaction", ["customer_id"])
    op.create_table(
        "payment_refund_attempt",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("payment_transaction_id", sa.String(length=36), sa.ForeignKey("payment_transaction.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider_refund_id", sa.String(length=80), nullable=True, unique=True),
        sa.Column("idempotency_key", sa.String(length=36), nullable=False, unique=True),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount_minor > 0", name="ck_payment_refund_attempt_amount"),
        sa.CheckConstraint("status IN ('pending', 'failed', 'processed')", name="ck_payment_refund_attempt_status"),
    )
    op.create_index("ix_payment_refund_attempt_payment_transaction_id", "payment_refund_attempt", ["payment_transaction_id"])
    op.create_table(
        "razorpay_webhook_event",
        sa.Column("id", sa.String(length=100), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "store_subscription_purchase",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("partner_id", sa.String(length=36), sa.ForeignKey("partner_profile.id"), nullable=False),
        sa.Column("store", sa.String(length=10), nullable=False),
        sa.Column("product_id", sa.String(length=150), nullable=False),
        sa.Column("purchase_token_hash", sa.String(length=64), nullable=False, unique=True),
        sa.Column("original_transaction_id", sa.String(length=120), nullable=True, unique=True),
        sa.Column("latest_transaction_id", sa.String(length=120), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_notification_id", sa.String(length=150), nullable=True),
        sa.Column("last_notification_signed_date_ms", sa.BigInteger(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("store IN ('apple', 'google')", name="ck_store_sub_purchase_store"),
        sa.CheckConstraint("status IN ('ACTIVE', 'EXPIRED', 'REVOKED')", name="ck_store_sub_purchase_status"),
    )
    op.create_index("ix_store_subscription_purchase_partner_id", "store_subscription_purchase", ["partner_id"])
    op.create_table(
        "store_notification",
        sa.Column("id", sa.String(length=200), primary_key=True),
        sa.Column("store", sa.String(length=10), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("store IN ('apple', 'google')", name="ck_store_notification_store"),
    )


def downgrade():
    op.drop_table("store_notification")
    op.drop_index("ix_store_subscription_purchase_partner_id", table_name="store_subscription_purchase")
    op.drop_table("store_subscription_purchase")
    op.drop_table("razorpay_webhook_event")
    op.drop_index("ix_payment_refund_attempt_payment_transaction_id", table_name="payment_refund_attempt")
    op.drop_table("payment_refund_attempt")
    op.drop_index("ix_payment_transaction_customer_id", table_name="payment_transaction")
    op.drop_index("ix_payment_transaction_restaurant_order_id", table_name="payment_transaction")
    op.drop_table("payment_transaction")
    with op.batch_alter_table("partner_profile") as batch:
        batch.drop_column("razorpay_account_id")
    with op.batch_alter_table("restaurant_order") as batch:
        batch.drop_constraint("ck_restaurant_order_payment_method", type_="check")
        batch.drop_constraint("ck_restaurant_order_payment_status", type_="check")
        batch.create_check_constraint("ck_restaurant_order_payment_method", "payment_method = 'pay_at_restaurant'")
        batch.create_check_constraint("ck_restaurant_order_payment_status", "payment_status = 'unpaid'")
