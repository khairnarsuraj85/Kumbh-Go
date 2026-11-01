from ..extensions import db
from .entities import Restaurant, TimestampMixin, utc_now
from .security import uid


class RestaurantOrder(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    restaurant_id = db.Column(
        db.String(36), db.ForeignKey("restaurant.id"), nullable=False, index=True
    )
    customer_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, index=True
    )
    status = db.Column(db.String(20), nullable=False, default="pending")
    fulfillment_type = db.Column(
        db.String(20), nullable=False, default="pickup"
    )
    payment_method = db.Column(
        db.String(30), nullable=False, default="pay_at_restaurant"
    )
    payment_status = db.Column(db.String(20), nullable=False, default="unpaid")
    currency = db.Column(db.String(3), nullable=False, default="INR")
    total_rupees = db.Column(db.Integer, nullable=False)
    idempotency_key = db.Column(db.String(100), nullable=False)
    request_hash = db.Column(db.String(64), nullable=False)
    items = db.relationship(
        "RestaurantOrderItem",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="RestaurantOrderItem.position",
    )
    __table_args__ = (
        db.UniqueConstraint(
            "customer_id", "idempotency_key", name="uq_restaurant_order_idempotency"
        ),
        db.CheckConstraint(
            "status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled', 'rejected')",
            name="ck_restaurant_order_status",
        ),
        db.CheckConstraint("fulfillment_type = 'pickup'", name="ck_restaurant_order_fulfillment"),
        db.CheckConstraint("payment_method IN ('pay_at_restaurant', 'razorpay')", name="ck_restaurant_order_payment_method"),
        db.CheckConstraint("payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'unknown', 'refund_pending', 'refund_failed', 'refunded')", name="ck_restaurant_order_payment_status"),
        db.CheckConstraint("currency = 'INR'", name="ck_restaurant_order_currency"),
        db.CheckConstraint("total_rupees >= 0", name="ck_restaurant_order_total"),
        db.CheckConstraint("length(request_hash) = 64", name="ck_restaurant_order_request_hash"),
        db.Index("ix_restaurant_order_restaurant_created", "restaurant_id", "created_at"),
        db.Index("ix_restaurant_order_customer_created", "customer_id", "created_at"),
    )

    def public(self):
        restaurant = db.session.get(Restaurant, self.restaurant_id)
        return {
            "id": self.id,
            "restaurant_id": self.restaurant_id,
            "restaurant_name": restaurant.name if restaurant else "Restaurant",
            "customer_id": self.customer_id,
            "status": self.status,
            "fulfillment_type": self.fulfillment_type,
            "payment_method": self.payment_method,
            "payment_status": self.payment_status,
            "currency": self.currency,
            "total_rupees": self.total_rupees,
            "items": [item.public() for item in self.items],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class RestaurantOrderItem(db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    order_id = db.Column(
        db.String(36),
        db.ForeignKey("restaurant_order.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    menu_item_id = db.Column(
        db.String(36), db.ForeignKey("menu_item.id", ondelete="SET NULL")
    )
    name_snapshot = db.Column(db.String(160), nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    unit_price_rupees = db.Column(db.Integer, nullable=False)
    line_total_rupees = db.Column(db.Integer, nullable=False)
    position = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)
    order = db.relationship("RestaurantOrder", back_populates="items")
    __table_args__ = (
        db.CheckConstraint("quantity BETWEEN 1 AND 20", name="ck_restaurant_order_item_quantity"),
        db.CheckConstraint("unit_price_rupees >= 0", name="ck_restaurant_order_item_price"),
        db.CheckConstraint("line_total_rupees >= 0", name="ck_restaurant_order_item_total"),
        db.CheckConstraint("position >= 0", name="ck_restaurant_order_item_position"),
        db.CheckConstraint(
            "line_total_rupees = quantity * unit_price_rupees",
            name="ck_restaurant_order_item_line_total",
        ),
    )

    def public(self):
        return {
            "id": self.id,
            "menu_item_id": self.menu_item_id,
            "name": self.name_snapshot,
            "quantity": self.quantity,
            "unit_price_rupees": self.unit_price_rupees,
            "line_total_rupees": self.line_total_rupees,
        }


class PaymentTransaction(TimestampMixin, db.Model):
    """Razorpay checkout lifecycle for a restaurant pickup order."""

    id = db.Column(db.String(36), primary_key=True, default=uid)
    restaurant_order_id = db.Column(
        db.String(36), db.ForeignKey("restaurant_order.id"), nullable=False, index=True
    )
    customer_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False, index=True)
    provider_order_id = db.Column(db.String(80), unique=True)
    provider_payment_id = db.Column(db.String(80), unique=True)
    provider_refund_id = db.Column(db.String(80), unique=True)
    refund_idempotency_key = db.Column(db.String(36), unique=True, nullable=False, default=uid)
    # Provider amounts are expressed in paise. The order total is an INR
    # signed 32-bit value, so multiplying it by 100 needs a 64-bit column.
    amount_minor = db.Column(db.BigInteger, nullable=False)
    currency = db.Column(db.String(3), nullable=False, default="INR")
    status = db.Column(db.String(24), nullable=False, default="created")
    __table_args__ = (
        db.CheckConstraint("amount_minor > 0", name="ck_payment_transaction_amount"),
        db.CheckConstraint("currency = 'INR'", name="ck_payment_transaction_currency"),
        db.CheckConstraint("status IN ('created', 'pending', 'captured', 'failed', 'unknown', 'refund_pending', 'refund_failed', 'refunded')", name="ck_payment_transaction_status"),
    )

    def public(self):
        return {
            "id": self.id,
            "restaurant_order_id": self.restaurant_order_id,
            "provider_order_id": self.provider_order_id,
            "provider_payment_id": self.provider_payment_id,
            "amount_minor": self.amount_minor,
            "currency": self.currency,
            "status": self.status,
        }


class PaymentRefundAttempt(TimestampMixin, db.Model):
    """One idempotent Razorpay refund request and its provider lifecycle."""

    id = db.Column(db.String(36), primary_key=True, default=uid)
    payment_transaction_id = db.Column(
        db.String(36),
        db.ForeignKey("payment_transaction.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider_refund_id = db.Column(db.String(80), unique=True)
    idempotency_key = db.Column(db.String(36), unique=True, nullable=False, default=uid)
    amount_minor = db.Column(db.BigInteger, nullable=False)
    status = db.Column(db.String(24), nullable=False, default="pending")
    __table_args__ = (
        db.CheckConstraint("amount_minor > 0", name="ck_payment_refund_attempt_amount"),
        db.CheckConstraint(
            "status IN ('pending', 'failed', 'processed')",
            name="ck_payment_refund_attempt_status",
        ),
    )


class RazorpayWebhookEvent(TimestampMixin, db.Model):
    id = db.Column(db.String(100), primary_key=True)
