from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from werkzeug.exceptions import BadRequest, Conflict, NotFound
from ..extensions import db
from ..models import Booking, Hotel, Parking
from ..models.catalog import Room, HotelAvailability
from ..models.entities import utc_now
from .discovery import owner_published
from .sessions import aware

INDIA_TZ = ZoneInfo("Asia/Kolkata")


def active_reservations(service_id, kind, start, end):
    return Booking.query.filter(
        Booking.service_id == service_id,
        Booking.service_type == kind,
        Booking.status.in_(["pending", "confirmed"]),
        Booking.start_time < end,
        Booking.end_time > start,
    )


def room_remaining(room, start, end):
    remaining = room.quantity
    local_start = aware(start).astimezone(INDIA_TZ)
    local_end = aware(end).astimezone(INDIA_TZ)
    day = local_start.date()
    while day < local_end.date():
        row = HotelAvailability.query.filter_by(room_id=room.id, date=day).first()
        night_end = datetime.combine(
            day + timedelta(days=1), datetime.min.time(), tzinfo=INDIA_TZ
        ).astimezone(timezone.utc)
        occupied = Booking.query.filter(
            Booking.service_id == room.id,
            Booking.service_type == "hotel",
            Booking.status.in_(["pending", "confirmed"]),
            Booking.start_time < night_end,
            Booking.end_time >= night_end,
        ).count()
        remaining = min(
            remaining, (min(room.quantity, row.available) if row else 0) - occupied
        )
        day += timedelta(days=1)
    return max(0, remaining)


def parking_remaining(parking, start, end):
    # Half-open intervals: departures free spaces for arrivals at the same time.
    events = []
    for booking in active_reservations(parking.id, "parking", start, end):
        events.extend(
            (
                (max(start, aware(booking.start_time)), 1),
                (min(end, aware(booking.end_time)), -1),
            )
        )
    occupied = peak = 0
    for _, delta in sorted(events):
        occupied += delta
        peak = max(peak, occupied)
    return max(0, parking.car_capacity - peak)


def reserve(data, user_id, start, end):
    kind = data["service_type"]
    if not start or not end or end <= start or end - start > timedelta(days=30):
        raise BadRequest("Bookings require a start and end, at most 30 days apart")
    if start < utc_now():
        raise BadRequest("Booking start must be in the future")
    if kind == "hotel":
        room = db.session.execute(
            db.select(Room).where(Room.id == data["service_id"]).with_for_update()
        ).scalar_one_or_none()
        if (
            not room
            or not room.is_active
            or not db.session.get(Hotel, room.hotel_id).is_active
            or not owner_published(db.session.get(Hotel, room.hotel_id))
        ):
            raise NotFound("Available room not found")
        local_start = aware(start).astimezone(INDIA_TZ)
        local_end = aware(end).astimezone(INDIA_TZ)
        nights = (local_end.date() - local_start.date()).days
        if not 1 <= nights <= 30:
            raise BadRequest("Stay must include at least one night")
        guests = data.get("metadata", {}).get("guests", 1)
        if (
            isinstance(guests, bool)
            or not isinstance(guests, int)
            or not 1 <= guests <= room.capacity
        ):
            raise BadRequest("Guest count exceeds room capacity")
        remaining = room_remaining(room, start, end)
    elif kind == "parking":
        parking = db.session.execute(
            db.select(Parking).where(Parking.id == data["service_id"]).with_for_update()
        ).scalar_one_or_none()
        if not parking or not owner_published(parking):
            raise NotFound("Parking not found")
        remaining = parking_remaining(parking, start, end)
    else:
        raise BadRequest(
            "Bookings support hotel rooms and car parking; use ride requests for rickshaws"
        )
    if remaining < 1:
        raise Conflict("No inventory is available for this interval")
    item = Booking(
        user_id=user_id,
        service_type=kind,
        service_id=data["service_id"],
        start_time=start,
        end_time=end,
        booking_metadata=data.get("metadata", {}),
        status="pending",
    )
    db.session.add(item)
    return item
