import uuid
from ..extensions import db
from .entities import TimestampMixin


def uid():
    return str(uuid.uuid4())


class AuthSession(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    user_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, index=True
    )
    refresh_jti = db.Column(db.String(36), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    revoked = db.Column(db.Boolean, default=False, nullable=False)


class OtpChallenge(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    phone = db.Column(db.String(20), nullable=False, index=True)
    code_hash = db.Column(db.String(255))
    provider = db.Column(db.String(20), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    attempts = db.Column(db.Integer, default=0, nullable=False)
    consumed = db.Column(db.Boolean, default=False, nullable=False)


class Upload(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    owner_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, index=True
    )
    storage_key = db.Column(db.String(200), nullable=False, unique=True)
    mime_type = db.Column(db.String(100), nullable=False)
    size = db.Column(db.Integer, nullable=False)
    purpose = db.Column(db.String(30), nullable=False)
    is_public = db.Column(db.Boolean, default=False, nullable=False)

    def public(self):
        return {
            "id": self.id,
            "url": f"/api/v1/uploads/{self.id}",
            "mime_type": self.mime_type,
            "size": self.size,
            "purpose": self.purpose,
            "is_public": self.is_public,
        }


class AuditEvent(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    actor_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    action = db.Column(db.String(100), nullable=False)
    resource_id = db.Column(db.String(100))
    request_id = db.Column(db.String(64))


class PushDevice(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    user_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, index=True
    )
    token = db.Column(db.String(255), unique=True, nullable=False)


class PushDelivery(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    notification_id = db.Column(
        db.String(36), db.ForeignKey("notification.id"), nullable=False
    )
    device_id = db.Column(
        db.String(36), db.ForeignKey("push_device.id"), nullable=False
    )
    attempts = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(30), nullable=False, default="pending")
    ticket_id = db.Column(db.String(100))
    __table_args__ = (
        db.UniqueConstraint("notification_id", "device_id", name="uq_push_delivery"),
    )
