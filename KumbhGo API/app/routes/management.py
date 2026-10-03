from datetime import date, datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from flask import Blueprint, g
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import Forbidden, NotFound, BadRequest, Conflict
from .. import response
from ..extensions import db
from ..models import Business, Restaurant, Hotel, Parking, Booking, User
from ..models.catalog import MenuItem, Room, HotelAvailability, Review, DriverProfile
from ..models.security import AuditEvent, PushDevice, PushDelivery
from ..models.entities import utc_now
from ..schemas.common import payload, model_payload, coordinates, fail
from ..services.notifications import notify
from ..services.sessions import aware
from ..utils.api import auth_required, list_response

management_bp = Blueprint("management", __name__, url_prefix="/api/v1")


def owned_business(business_id):
    business = db.session.get(Business, business_id)
    user = db.session.get(User, get_jwt_identity())
    if not business:
        raise NotFound()
    if business.owner_id != user.id and user.role not in {"admin", "super_admin"}:
        raise Forbidden()
    if business.status != "approved":
        raise Forbidden("The business must be approved first")
    from ..models.partners import PartnerProfile
    from ..services.partners import require_access
    if PartnerProfile.query.filter_by(user_id=business.owner_id).first():
        require_access(business.owner_id)
    return business


def audit(action, resource_id):
    db.session.add(
        AuditEvent(
            actor_id=get_jwt_identity(),
            action=action,
            resource_id=resource_id,
            request_id=g.get("request_id"),
        )
    )


@management_bp.put("/businesses/<business_id>/listing")
@auth_required({"business_owner", "admin", "super_admin"})
def update_listing(business_id):
    business = owned_business(business_id)
    model = {"restaurant": Restaurant, "hotel": Hotel, "parking": Parking}.get(
        business.category
    )
    if not model:
        raise BadRequest("This category has no bookable listing")
    allowed = {c.name for c in model.__table__.columns} - {
        "id",
        "business_id",
        "created_at",
        "updated_at",
        "availability_at",
    }
    data = model_payload(model, allowed, {"name", "address", "latitude", "longitude"})
    if model is Parking and any(
        k in data for k in ("available_car_spaces", "available_bike_spaces")
    ):
        data["availability_at"] = utc_now()
        for kind in ("car", "bike"):
            if data.get(f"available_{kind}_spaces", 0) > data.get(
                f"{kind}_capacity", 0
            ):
                fail("availability", "Spaces cannot exceed capacity")
    listing = model.query.filter_by(business_id=business.id).first()
    if not listing:
        listing = model(business_id=business.id)
        db.session.add(listing)
    for key, value in data.items():
        setattr(listing, key, value)
    db.session.commit()
    return response(listing.public())


@management_bp.get("/businesses/<business_id>/listing")
@auth_required({"business_owner", "admin", "super_admin"})
def listing(business_id):
    business = owned_business(business_id)
    model = {"restaurant": Restaurant, "hotel": Hotel, "parking": Parking}.get(
        business.category
    )
    item = model.query.filter_by(business_id=business.id).first() if model else None
    return response(item.public() if item else None)


@management_bp.post("/businesses/<business_id>/menu")
@auth_required({"business_owner", "admin", "super_admin"})
def add_menu(business_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    data = model_payload(
        MenuItem, {"name", "description", "price", "is_available"}, {"name", "price"}
    )
    item = MenuItem(restaurant_id=restaurant.id, **data)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), status=201)


@management_bp.post("/businesses/<business_id>/rooms")
@auth_required({"business_owner", "admin", "super_admin"})
def add_room(business_id):
    owned_business(business_id)
    hotel = Hotel.query.filter_by(business_id=business_id).first_or_404()
    data = model_payload(
        Room,
        {"name", "capacity", "quantity", "price", "is_active"},
        {"name", "capacity", "quantity", "price"},
    )
    if data["capacity"] < 1 or data["quantity"] < 1:
        raise BadRequest("Capacity and quantity must be positive")
    item = Room(hotel_id=hotel.id, **data)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), status=201)


@management_bp.put("/businesses/<business_id>/rooms/<room_id>/availability")
@auth_required({"business_owner", "admin", "super_admin"})
def set_availability(business_id, room_id):
    owned_business(business_id)
    hotel = Hotel.query.filter_by(business_id=business_id).first_or_404()
    room = db.session.execute(
        db.select(Room)
        .where(Room.id == room_id, Room.hotel_id == hotel.id)
        .with_for_update()
    ).scalar_one_or_none()
    if not room:
        raise NotFound()
    data = payload()
    try:
        day = date.fromisoformat(data["date"])
        available = data["available"]
        if (
            isinstance(available, bool)
            or not isinstance(available, int)
            or not 0 <= available <= room.quantity
        ):
            raise ValueError
    except (ValueError, KeyError, TypeError):
        raise BadRequest(
            "Provide date YYYY-MM-DD and available between 0 and room quantity"
        ) from None
    night_end = datetime.combine(
        day + timedelta(days=1),
        datetime.min.time(),
        tzinfo=ZoneInfo("Asia/Kolkata"),
    ).astimezone(timezone.utc)
    booked = Booking.query.filter(
        Booking.service_type == "hotel",
        Booking.service_id == room.id,
        Booking.status.in_(["pending", "confirmed"]),
        Booking.start_time < night_end,
        Booking.end_time >= night_end,
    ).count()
    if available < booked:
        raise Conflict("Cannot reduce inventory below active reservations")
    row = HotelAvailability.query.filter_by(room_id=room.id, date=day).first()
    if not row:
        row = HotelAvailability(room_id=room.id, date=day)
        db.session.add(row)
    row.available = available
    db.session.commit()
    return response({"date": day.isoformat(), "available": available})


def business_service_ids(business_id):
    ids = [business_id]
    from ..models.partners import PartnerProfile
    profile = PartnerProfile.query.filter_by(business_id=business_id).first()
    if profile:
        ids.append(profile.id)
    for model in (Restaurant, Hotel, Parking):
        listing = model.query.filter_by(business_id=business_id).first()
        if listing:
            ids.append(listing.id)
            if model is Hotel:
                ids.extend(r.id for r in Room.query.filter_by(hotel_id=listing.id))
    return ids


@management_bp.get("/businesses/<business_id>/bookings")
@auth_required({"business_owner", "admin", "super_admin"})
def owner_bookings(business_id):
    owned_business(business_id)
    return list_response(
        Booking.query.filter(
            Booking.service_id.in_(business_service_ids(business_id))
        ).order_by(Booking.created_at.desc())
    )


@management_bp.post("/businesses/<business_id>/bookings/<booking_id>/status")
@auth_required({"business_owner", "admin", "super_admin"})
def booking_status(business_id, booking_id):
    owned_business(business_id)
    item = (
        Booking.query.filter(
            Booking.id == booking_id,
            Booking.service_id.in_(business_service_ids(business_id)),
        )
        .with_for_update()
        .first_or_404()
    )
    status = payload().get("status")
    transitions = {
        "pending": {"confirmed", "failed"},
        "confirmed": {"completed", "cancelled"},
    }
    if status not in transitions.get(item.status, set()):
        raise Conflict("Invalid booking transition")
    item.status = status
    notify(item.user_id, "Booking " + status, "Your booking status has changed.")
    audit("booking." + status, item.id)
    db.session.commit()
    return response(item.public())


@management_bp.post("/restaurants/<restaurant_id>/reviews")
@auth_required()
def review(restaurant_id):
    Restaurant.query.filter_by(id=restaurant_id, is_active=True).first_or_404()
    data = model_payload(Review, {"rating", "comment"}, {"rating", "comment"})
    if not 1 <= data["rating"] <= 5:
        raise BadRequest("Rating must be between 1 and 5")
    item = Review(restaurant_id=restaurant_id, user_id=get_jwt_identity(), **data)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), status=201)


@management_bp.put("/driver/profile")
@auth_required({"driver"})
def driver_profile():
    data = payload()
    point = coordinates(data)
    if (
        not isinstance(data.get("available"), bool)
        or not isinstance(data.get("vehicle_number"), str)
        or len(data["vehicle_number"]) > 30
        or not data["vehicle_number"].strip()
    ):
        raise BadRequest("Vehicle number and availability are required")
    item = DriverProfile.query.filter_by(user_id=get_jwt_identity()).first()
    if not item:
        item = DriverProfile(user_id=get_jwt_identity())
        db.session.add(item)
    item.vehicle_number = data["vehicle_number"]
    item.latitude, item.longitude = point["latitude"], point["longitude"]
    item.location_at, item.available = utc_now(), data["available"]
    db.session.commit()
    return response(
        {**item.public(), "approved": item.approved, "available": item.available}
    )


@management_bp.get("/driver/requests")
@auth_required({"driver"})
def driver_requests():
    driver = DriverProfile.query.filter_by(
        user_id=get_jwt_identity(), approved=True
    ).first_or_404()
    return list_response(
        Booking.query.filter(
            Booking.service_type == "rickshaw",
            (Booking.driver_id == driver.id)
            | (
                (Booking.ride_status == "searching")
                & Booking.status.in_(["pending", "confirmed"])
            ),
        ).order_by(Booking.created_at.desc())
    )


@management_bp.post("/driver/requests/<booking_id>/status")
@auth_required({"driver"})
def driver_status(booking_id):
    driver = db.session.execute(
        db.select(DriverProfile)
        .where(
            DriverProfile.user_id == get_jwt_identity(),
            DriverProfile.approved.is_(True),
        )
        .with_for_update()
    ).scalar_one_or_none()
    if not driver:
        raise Forbidden("Driver approval required")
    item = db.session.execute(
        db.select(Booking)
        .where(Booking.id == booking_id, Booking.service_type == "rickshaw")
        .with_for_update()
    ).scalar_one_or_none()
    if not item:
        raise NotFound()
    status = payload().get("status")
    transitions = {
        "searching": {"accepted"},
        "accepted": {"arriving", "cancelled"},
        "arriving": {"trip_started", "cancelled"},
        "trip_started": {"completed"},
    }
    if status not in transitions.get(item.ride_status, set()) or (
        item.driver_id and item.driver_id != driver.id
    ):
        raise Conflict("Ride is no longer available or transition is invalid")
    if status == "accepted":
        busy = Booking.query.filter(
            Booking.driver_id == driver.id, Booking.status.in_(["pending", "confirmed"])
        ).first()
        if (
            busy
            or not driver.available
            or not driver.location_at
            or aware(driver.location_at) < utc_now() - timedelta(minutes=5)
        ):
            raise Conflict("Driver is unavailable")
        driver.available = False
        item.driver_id = driver.id
    item.ride_status = status
    item.status = status if status in {"completed", "cancelled"} else "confirmed"
    if status in {"completed", "cancelled"}:
        driver.available = True
    notify(item.user_id, "Ride " + status, "Your ride status has changed.")
    db.session.commit()
    return response(item.public())


@management_bp.get("/admin/drivers")
@auth_required({"admin", "super_admin"})
def drivers():
    return list_response(DriverProfile.query.order_by(DriverProfile.created_at.desc()))


@management_bp.post("/admin/drivers/<driver_id>/approve")
@auth_required({"admin", "super_admin"})
def approve_driver(driver_id):
    item = db.session.get(DriverProfile, driver_id)
    if not item:
        raise NotFound()
    item.approved = True
    audit("driver.approve", item.id)
    db.session.commit()
    return response(item.public())


@management_bp.put("/notifications/device")
@auth_required()
def register_device():
    import re

    token = payload().get("token", "")
    if not isinstance(token, str) or not re.fullmatch(
        r"(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]", token
    ):
        raise BadRequest("Invalid Expo push token")
    item = PushDevice.query.filter_by(token=token).first()
    if item and item.user_id != get_jwt_identity():
        raise Conflict("Device belongs to another account")
    if not item:
        db.session.add(PushDevice(user_id=get_jwt_identity(), token=token))
        db.session.commit()
    return response(None, "Device registered")


@management_bp.delete("/notifications/device")
@auth_required()
def remove_device():
    token = payload().get("token")
    device = PushDevice.query.filter_by(user_id=get_jwt_identity(), token=token).first()
    if device:
        PushDelivery.query.filter_by(device_id=device.id).delete()
        db.session.delete(device)
    db.session.commit()
    return response(None, "Device removed")
