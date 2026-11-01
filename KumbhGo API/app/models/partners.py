from ..extensions import db
from .entities import TimestampMixin
from .security import uid


class PartnerProfile(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    user_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), unique=True, nullable=False
    )
    business_id = db.Column(db.String(36), db.ForeignKey("business.id"), unique=True)
    partner_type = db.Column(db.String(30), nullable=False)
    common = db.Column(db.JSON, default=dict, nullable=False)
    details = db.Column(db.JSON, default=dict, nullable=False)
    operations = db.Column(db.JSON, default=dict, nullable=False)
    verification_status = db.Column(db.String(30), default="DRAFT", nullable=False)
    review_note = db.Column(db.String(1000), default="", nullable=False)
    # Razorpay Route linked-account ID; assigned by an administrator after
    # Razorpay completes the restaurant's account onboarding.
    razorpay_account_id = db.Column(db.String(40))


class PartnerDocument(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False
    )
    document_type = db.Column(db.String(50), nullable=False)
    upload_id = db.Column(db.String(36), db.ForeignKey("upload.id"), nullable=False)
    __table_args__ = (
        db.UniqueConstraint("partner_id", "document_type", name="uq_partner_document"),
    )


class SubscriptionPlan(TimestampMixin, db.Model):
    id = db.Column(db.String(40), primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    currency = db.Column(db.String(3), nullable=False, default="INR")
    monthly_price_minor = db.Column(db.Integer, nullable=False)
    trial_days = db.Column(db.Integer, nullable=False)
    active = db.Column(db.Boolean, default=True, nullable=False)

    def public(self):
        return {
            key: getattr(self, key)
            for key in ("id", "name", "currency", "monthly_price_minor", "trial_days")
        }


class PartnerSubscription(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), unique=True, nullable=False
    )
    plan_id = db.Column(
        db.String(40), db.ForeignKey("subscription_plan.id"), nullable=False
    )
    status = db.Column(db.String(20), nullable=False, default="TRIAL")
    trial_started_at = db.Column(db.DateTime(timezone=True), nullable=False)
    valid_until = db.Column(db.DateTime(timezone=True), nullable=False)
    billing_reference = db.Column(db.String(120))


class PartnerPayment(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False
    )
    billing_reference = db.Column(db.String(120), unique=True, nullable=False)


class StoreSubscriptionPurchase(TimestampMixin, db.Model):
    """Store-verified subscription ownership; never stores raw store tokens."""

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    store = db.Column(db.String(10), nullable=False)
    product_id = db.Column(db.String(150), nullable=False)
    purchase_token_hash = db.Column(db.String(64), nullable=False, unique=True)
    original_transaction_id = db.Column(db.String(120), unique=True)
    latest_transaction_id = db.Column(db.String(120))
    status = db.Column(db.String(20), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    last_notification_id = db.Column(db.String(150))
    last_notification_signed_date_ms = db.Column(db.BigInteger)
    __table_args__ = (
        db.CheckConstraint("store IN ('apple', 'google')", name="ck_store_sub_purchase_store"),
        db.CheckConstraint("status IN ('ACTIVE', 'EXPIRED', 'REVOKED')", name="ck_store_sub_purchase_status"),
    )


class StoreNotification(TimestampMixin, db.Model):
    """Idempotency ledger for Apple and Google subscription notifications."""

    id = db.Column(db.String(200), primary_key=True)
    store = db.Column(db.String(10), nullable=False)
    __table_args__ = (
        db.CheckConstraint("store IN ('apple', 'google')", name="ck_store_notification_store"),
    )


class JourneyPlan(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    user_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, index=True
    )
    preferences = db.Column(db.JSON, default=dict, nullable=False)

    def public(self):
        return {
            "id": self.id,
            "preferences": self.preferences,
            "status": "DRAFT",
            "updated_at": self.updated_at.isoformat(),
        }
