import logging

from ..extensions import db
from ..models import Notification
from ..models.security import PushDevice, PushDelivery
from .providers import send_push


logger = logging.getLogger(__name__)


def notify(user_id, title, message, path="/bookings", notification_type="booking"):
    item = Notification(
        user_id=user_id,
        type=notification_type,
        title=title,
        message=message,
        deep_link=path,
    )
    db.session.add(item)
    db.session.flush()
    for device in PushDevice.query.filter_by(user_id=user_id).all():
        db.session.add(PushDelivery(notification_id=item.id, device_id=device.id))
    return item


def deliver_pending():
    # One worker at a time; SKIP LOCKED lets PostgreSQL workers share the queue.
    rows = db.session.execute(
        db.select(PushDelivery)
        .where(PushDelivery.status == "pending", PushDelivery.attempts < 5)
        .with_for_update(skip_locked=True)
        .limit(100)
    ).scalars()
    sent = 0
    for row in rows:
        row.attempts += 1
        device = db.session.get(PushDevice, row.device_id)
        try:
            row.ticket_id = send_push(
                device.token, db.session.get(Notification, row.notification_id)
            )
            row.status = "accepted"
            sent += 1
        except Exception:
            logger.exception(
                "Push delivery failed delivery_id=%s device_id=%s attempt=%s",
                row.id,
                row.device_id,
                row.attempts,
            )
            row.status = "failed" if row.attempts >= 5 else "pending"
    db.session.commit()
    return sent
