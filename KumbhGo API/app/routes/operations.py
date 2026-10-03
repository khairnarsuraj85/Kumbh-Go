from datetime import datetime, timezone
import json

from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity

from .. import error_response, response
from ..extensions import db
from ..models import Booking, LostFoundItem, Notification
from ..schemas.common import coordinates, model_payload, payload, fail
from ..services.providers import route_estimate
from ..services.inventory import reserve
from ..services.notifications import notify
from ..utils.api import auth_required, list_response

operations_bp = Blueprint("operations", __name__, url_prefix="/api/v1")
MAX_BOOKING_METADATA_BYTES = 4096


@operations_bp.post("/rickshaw/estimate")
def estimate_ride():
    data = payload()
    return response(
        route_estimate(
            coordinates(data.get("pickup")), coordinates(data.get("destination"))
        )
    )


@operations_bp.get("/rickshaw/drivers/nearby")
def nearby_drivers():
    from ..models.catalog import DriverProfile
    from ..services.discovery import discover
    from ..models.entities import utc_now
    from datetime import timedelta
    from ..models.partners import PartnerProfile, PartnerSubscription

    enrolled = db.select(PartnerProfile.user_id)
    eligible = db.select(PartnerProfile.user_id).join(
        PartnerSubscription, PartnerSubscription.partner_id == PartnerProfile.id
    ).where(
        PartnerProfile.partner_type == "AUTO_RICKSHAW",
        PartnerProfile.verification_status == "APPROVED",
        PartnerSubscription.status.in_(["TRIAL", "ACTIVE"]),
        PartnerSubscription.valid_until > utc_now(),
    )

    return discover(
        DriverProfile.query.filter(
            DriverProfile.approved.is_(True),
            DriverProfile.available.is_(True),
            DriverProfile.location_at > utc_now() - timedelta(minutes=5),
            DriverProfile.user_id.not_in(enrolled) | DriverProfile.user_id.in_(eligible),
        ),
        DriverProfile,
        serializer=lambda driver: {"id": driver.id, "available": driver.available},
        distance_precision=0,
    )


@operations_bp.post("/rickshaw/requests")
@auth_required()
def request_ride():
    data = request.get_json(silent=True) or {}
    if not data.get("pickup") or not data.get("destination"):
        return error_response(
            "VALIDATION_ERROR", "pickup and destination are required", 400
        )
    data = {
        "pickup": coordinates(data.get("pickup")),
        "destination": coordinates(data.get("destination")),
    }
    booking = Booking(
        user_id=get_jwt_identity(),
        service_type="rickshaw",
        service_id="unassigned",
        booking_metadata=data,
        status="pending",
        ride_status="searching",
    )
    db.session.add(booking)
    db.session.commit()
    return response(
        {
            "id": booking.id,
            "status": "searching",
            "created_at": booking.created_at.isoformat(),
        },
        "Ride request created",
        201,
    )


@operations_bp.get("/rickshaw/requests/<request_id>")
@auth_required()
def ride_status(request_id):
    booking = Booking.query.filter_by(
        id=request_id, user_id=get_jwt_identity(), service_type="rickshaw"
    ).first()
    if not booking:
        return error_response("NOT_FOUND", "Ride request not found", 404)
    status = booking.ride_status or booking.status
    from ..models.catalog import DriverProfile

    driver = (
        db.session.get(DriverProfile, booking.driver_id) if booking.driver_id else None
    )
    return response(
        {
            "id": booking.id,
            "status": status,
            "metadata": booking.booking_metadata,
            "driver": driver.public() if driver else None,
        }
    )


@operations_bp.post("/lost-found/lost")
@operations_bp.post("/lost-found/found")
@auth_required()
def report_lost_found():
    data = model_payload(
        LostFoundItem,
        {
            "description",
            "location",
            "latitude",
            "longitude",
            "date_time",
            "photo_url",
            "contact_method",
        },
        {"description", "location", "date_time", "contact_method"},
    )
    item_type = "lost" if request.path.endswith("/lost") else "found"
    date_time = data["date_time"]
    item = LostFoundItem(
        user_id=get_jwt_identity(),
        item_type=item_type,
        description=data["description"],
        location=data["location"],
        latitude=data.get("latitude"),
        longitude=data.get("longitude"),
        date_time=date_time,
        photo_url=data.get("photo_url"),
        contact_method=data["contact_method"],
    )
    db.session.add(item)
    db.session.commit()
    return response(item.public(), "Lost and found report created", 201)


@operations_bp.get("/lost-found")
def lost_found():
    return list_response(
        LostFoundItem.query.filter_by(status="reported").order_by(
            LostFoundItem.created_at.desc()
        )
    )


@operations_bp.get("/lost-found/<item_id>")
def lost_found_item(item_id):
    item = db.session.get(LostFoundItem, item_id)
    return (
        error_response("NOT_FOUND", "Item not found", 404)
        if not item
        else response(item.public())
    )


@operations_bp.post("/bookings")
@auth_required()
def create_booking():
    data = payload()
    metadata = data.get("metadata", {})
    if not isinstance(metadata, dict):
        fail("metadata", "Use an object")
    try:
        metadata_size = len(
            json.dumps(metadata, ensure_ascii=False, allow_nan=False).encode("utf-8")
        )
    except (TypeError, ValueError):
        fail("metadata", "Use valid JSON values")
    if metadata_size > MAX_BOOKING_METADATA_BYTES:
        fail("metadata", f"Limit metadata to {MAX_BOOKING_METADATA_BYTES} bytes")
    required = ["service_type", "service_id"]
    missing = [field for field in required if not data.get(field)]
    if missing:
        return error_response(
            "VALIDATION_ERROR",
            "Invalid request",
            400,
            {field: "This field is required" for field in missing},
        )
    dates = {}
    for field in ("start_time", "end_time"):
        value = data.get(field)
        if value is None:
            dates[field] = None
            continue
        try:
            if not isinstance(value, str):
                raise ValueError
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None or parsed.utcoffset() is None:
                raise ValueError
            dates[field] = parsed.astimezone(timezone.utc)
        except ValueError:
            return error_response(
                "VALIDATION_ERROR",
                "Invalid request",
                400,
                {field: "Use an ISO-8601 timestamp with a timezone"},
            )
    if (
        dates["start_time"]
        and dates["end_time"]
        and dates["end_time"] <= dates["start_time"]
    ):
        return error_response(
            "VALIDATION_ERROR",
            "Invalid request",
            400,
            {"end_time": "Must be later than start_time"},
        )
    booking = reserve(data, get_jwt_identity(), dates["start_time"], dates["end_time"])
    notify(
        get_jwt_identity(),
        "Booking requested",
        "Your reservation is pending operator confirmation.",
    )
    db.session.commit()
    return response(booking.public(), "Booking created", 201)


@operations_bp.get("/bookings")
@auth_required()
def bookings():
    return list_response(
        Booking.query.filter_by(user_id=get_jwt_identity()).order_by(
            Booking.created_at.desc()
        )
    )


@operations_bp.get("/bookings/<booking_id>")
@auth_required()
def booking(booking_id):
    item = Booking.query.filter_by(id=booking_id, user_id=get_jwt_identity()).first()
    return (
        error_response("NOT_FOUND", "Booking not found", 404)
        if not item
        else response(item.public())
    )


@operations_bp.post("/bookings/<booking_id>/cancel")
@auth_required()
def cancel_booking(booking_id):
    # Use the same driver -> booking lock order as driver status transitions.
    from ..models.catalog import DriverProfile

    driver_id = db.session.scalar(
        db.select(Booking.driver_id).where(
            Booking.id == booking_id, Booking.user_id == get_jwt_identity()
        )
    )
    driver = (
        db.session.execute(
            db.select(DriverProfile)
            .where(DriverProfile.id == driver_id)
            .with_for_update()
        ).scalar_one_or_none()
        if driver_id
        else None
    )
    item = db.session.execute(
        db.select(Booking)
        .where(Booking.id == booking_id, Booking.user_id == get_jwt_identity())
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one_or_none()
    if not item:
        return error_response("NOT_FOUND", "Booking not found", 404)
    if item.status == "cancelled":
        return response(item.public(), "Booking already cancelled")
    if item.ride_status == "trip_started":
        return error_response(
            "CONFLICT", "An active trip cannot be cancelled here", 409
        )
    if item.driver_id and not driver:
        db.session.rollback()
        return error_response(
            "CONFLICT", "Driver assignment changed; retry cancellation", 409
        )
    if item.status not in {"pending", "confirmed", "cancelled"}:
        return error_response("CONFLICT", "This booking cannot be cancelled", 409)
    item.status = "cancelled"
    if item.service_type == "rickshaw":
        item.ride_status = "cancelled"
        if driver:
            driver.available = True
    notify(get_jwt_identity(), "Booking cancelled", "Your reservation was cancelled.")
    db.session.commit()
    return response(item.public(), "Booking cancelled")


@operations_bp.get("/notifications")
@auth_required()
def notifications():
    return list_response(
        Notification.query.filter_by(user_id=get_jwt_identity()).order_by(
            Notification.created_at.desc()
        )
    )


@operations_bp.post("/notifications/<notification_id>/read")
@auth_required()
def read_notification(notification_id):
    item = Notification.query.filter_by(
        id=notification_id, user_id=get_jwt_identity()
    ).first()
    if not item:
        return error_response("NOT_FOUND", "Notification not found", 404)
    item.is_read = True
    db.session.commit()
    return response(item.public(), "Notification marked as read")


@operations_bp.post("/notifications/read-all")
@auth_required()
def read_all_notifications():
    Notification.query.filter_by(user_id=get_jwt_identity(), is_read=False).update(
        {"is_read": True}
    )
    db.session.commit()
    return response(None, "Notifications marked as read")
