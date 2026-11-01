from datetime import date, datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from flask import Blueprint, g
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import Forbidden, NotFound, BadRequest, Conflict
from .. import response
from ..extensions import db
from ..models import Business, Restaurant, Hotel, Parking, Booking, User
from ..models.partners import PartnerProfile
from ..models.catalog import (
    MenuCategory,
    MenuItem,
    Room,
    HotelAvailability,
    Review,
    DriverProfile,
)
from ..models.security import AuditEvent, PushDevice, PushDelivery
from ..models.entities import utc_now
from ..schemas.common import payload, model_payload, coordinates, fail
from ..services.partner_catalog import (
    HOTEL_AMENITIES,
    HOTEL_BED_TYPES,
    HOTEL_PROPERTY_TYPES,
    RESTAURANT_CUISINES,
    MEDIA_CATEGORIES,
    PARKING_FACILITY_TYPES,
    PARKING_VEHICLE_CATEGORIES,
    PARKING_PRICING_MODELS,
)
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


def validate_gallery(images, categories, field):
    for image in images or []:
        if isinstance(image, dict) and image.get("category", "other") not in categories:
            fail(field, "Choose a photo category supported by this partner type")


def validate_choice_list(values, allowed, field):
    if values is not None and any(value not in allowed for value in values):
        fail(field, "Choose supported options from the partner catalog")


def validate_parking_listing_data(data, listing):
    if "facility_type" in data and data["facility_type"] not in PARKING_FACILITY_TYPES:
        fail("facility_type", "Choose a facility type from the partner catalog")
    if "vehicle_capacities" in data and not isinstance(data["vehicle_capacities"], dict):
        fail("vehicle_capacities", "Use a capacity map by supported vehicle category")
    if "photos" in data:
        validate_gallery(data["photos"], MEDIA_CATEGORIES["PARKING"], "photos")
    if "opening_hours" in data:
        validate_opening_hours(data["opening_hours"])
    if "status" in data and data["status"] not in {
        "open", "closed", "unavailable", "unknown"
    }:
        fail("status", "Choose open, closed, unavailable or unknown")

    configured = dict(
        listing.vehicle_capacities or {}
    ) if listing and isinstance(listing.vehicle_capacities, dict) else {}
    if listing and not configured:
        configured = {
            "car": listing.car_capacity or 0,
            "two_wheeler": listing.bike_capacity or 0,
        }
    capacity_changed = "vehicle_capacities" in data
    if capacity_changed:
        configured = data["vehicle_capacities"]
        if any(
            key not in PARKING_VEHICLE_CATEGORIES
            or isinstance(value, bool)
            or not isinstance(value, int)
            or value < 0
            for key, value in configured.items()
        ):
            fail(
                "vehicle_capacities",
                "Use non-negative whole spaces for supported vehicle categories",
            )
    for legacy_field, category in (
        ("car_capacity", "car"),
        ("bike_capacity", "two_wheeler"),
    ):
        if legacy_field in data:
            configured[category] = data[legacy_field]
            capacity_changed = True
    if capacity_changed:
        if any(key not in PARKING_VEHICLE_CATEGORIES for key in configured):
            fail("vehicle_capacities", "Choose supported vehicle categories")
        data["vehicle_capacities"] = configured
        data["car_capacity"] = configured.get("car", 0)
        data["bike_capacity"] = configured.get("two_wheeler", 0)

    live = (
        dict(listing.available_by_vehicle or {})
        if listing and isinstance(listing.available_by_vehicle, dict)
        else {}
    )
    if listing and not live:
        live = {
            category: count
            for category, count in (
                ("car", listing.available_car_spaces),
                ("two_wheeler", listing.available_bike_spaces),
            )
            if count is not None
        }
    live_changed = "available_by_vehicle" in data
    if live_changed:
        if not isinstance(data["available_by_vehicle"], dict):
            fail("available_by_vehicle", "Use an availability map by vehicle category")
        live = data["available_by_vehicle"]
        if any(
            key not in PARKING_VEHICLE_CATEGORIES
            or isinstance(value, bool)
            or not isinstance(value, int)
            or value < 0
            for key, value in live.items()
        ):
            fail(
                "available_by_vehicle",
                "Use non-negative whole available spaces for supported categories",
            )
    for legacy_field, category in (
        ("available_car_spaces", "car"),
        ("available_bike_spaces", "two_wheeler"),
    ):
        if legacy_field in data:
            if data[legacy_field] is None:
                live.pop(category, None)
            else:
                live[category] = data[legacy_field]
            live_changed = True

    capacities_for_check = configured
    if capacity_changed and not live_changed and listing:
        old_updated = aware(listing.availability_at) if listing.availability_at else None
        if not old_updated or old_updated <= utc_now() - timedelta(minutes=15):
            live = {}
            data["available_by_vehicle"] = {}
            data["available_car_spaces"] = None
            data["available_bike_spaces"] = None
            data["status"] = "unknown"
            live_changed = True
    if any(
        category not in capacities_for_check
        or value > capacities_for_check.get(category, 0)
        for category, value in live.items()
    ):
        fail("availability", "Available spaces cannot exceed configured capacity")

    if live_changed:
        data["available_by_vehicle"] = live
        data["available_car_spaces"] = live.get("car")
        data["available_bike_spaces"] = live.get("two_wheeler")
        data["availability_at"] = utc_now()
    elif "status" in data:
        # A status-only update must not refresh old availability counts.
        data["available_by_vehicle"] = {}
        data["available_car_spaces"] = None
        data["available_bike_spaces"] = None
        data["availability_at"] = utc_now()

    prices = data.get(
        "pricing",
        listing.pricing if listing and isinstance(listing.pricing, dict) else {},
    )
    if not isinstance(prices, dict):
        fail("pricing", "Use a rate map by supported vehicle category")
    if any(
        category not in PARKING_VEHICLE_CATEGORIES
        or category not in capacities_for_check
        or capacities_for_check.get(category, 0) < 1
        or not isinstance(rate, dict)
        or set(rate) - {"model", "amount", "duration_minutes", "description"}
        or rate.get("model") not in PARKING_PRICING_MODELS
        or isinstance(rate.get("amount"), bool)
        or not isinstance(rate.get("amount"), int)
        or rate["amount"] < 0
        or (
            "description" in rate
            and (
                not isinstance(rate["description"], str)
                or len(rate["description"]) > 120
                or not rate["description"].strip()
            )
        )
        or (
            rate.get("model") == "other"
            and not rate.get("description", "").strip()
        )
        or (
            rate.get("model") == "fixed_duration"
            and (
                isinstance(rate.get("duration_minutes"), bool)
                or not isinstance(rate.get("duration_minutes"), int)
                or rate["duration_minutes"] < 1
            )
        )
        or (
            "duration_minutes" in rate
            and rate["duration_minutes"] is not None
            and (
                isinstance(rate["duration_minutes"], bool)
                or not isinstance(rate["duration_minutes"], int)
                or rate["duration_minutes"] < 1
            )
        )
        for category, rate in prices.items()
    ):
        fail(
            "pricing",
            "Set a supported rate model and a non-negative whole INR amount for each accepted vehicle category",
        )
    if "pricing" in data:
        data["price"] = min(
            (rate["amount"] for rate in data["pricing"].values()), default=None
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
    listing = model.query.filter_by(business_id=business.id).first()
    if model is Hotel:
        validate_choice_list(data.get("amenities"), HOTEL_AMENITIES, "amenities")
        if data.get("hotel_type") and data["hotel_type"] not in HOTEL_PROPERTY_TYPES:
            fail("hotel_type", "Choose a property type from the partner catalog")
        if "images" in data:
            validate_gallery(data["images"], MEDIA_CATEGORIES["HOTEL"], "images")
        for key in ("check_in", "check_out"):
            value = data.get(key)
            if value is not None and (
                len(value) != 5 or value[2] != ":"
            ):
                fail(key, "Use 24-hour time in HH:MM format")
            if value is not None:
                try:
                    datetime.strptime(value, "%H:%M")
                except ValueError:
                    fail(key, "Use a valid 24-hour time")
    elif model is Restaurant:
        validate_choice_list(data.get("cuisines"), RESTAURANT_CUISINES, "cuisines")
        if "images" in data:
            validate_gallery(data["images"], MEDIA_CATEGORIES["RESTAURANT"], "images")
    elif model is Parking:
        validate_parking_listing_data(data, listing)
    if not listing:
        listing = model(business_id=business.id)
        db.session.add(listing)
    for key, value in data.items():
        setattr(listing, key, value)
    if model is Restaurant and "opening_hours" in data:
        validate_opening_hours(data["opening_hours"])
    db.session.commit()
    return response(
        listing.management_public() if model is Parking else listing.public()
    )


def validate_opening_hours(hours):
    """Use Monday=0 through Sunday=6, each with up to three local-time slots."""
    if not isinstance(hours, dict) or set(hours) - {str(day) for day in range(7)}:
        fail("opening_hours", "Use weekday keys 0 through 6")
    for day, slots in hours.items():
        if not isinstance(slots, list) or len(slots) > 3:
            fail("opening_hours", "Each day can have up to three time slots")
        normalized = []
        for slot in slots:
            if (
                not isinstance(slot, list)
                or len(slot) != 2
                or any(not isinstance(value, str) for value in slot)
                or any(len(value) != 5 or value[2] != ":" for value in slot)
            ):
                fail("opening_hours", "Use time slots in HH:MM format")
            try:
                start = datetime.strptime(slot[0], "%H:%M").time()
                end = datetime.strptime(slot[1], "%H:%M").time()
            except ValueError:
                fail("opening_hours", "Use valid 24-hour times")
            if start >= end:
                fail("opening_hours", "Each opening time must precede closing time")
            normalized.append((start, end))
        normalized.sort()
        if any(normalized[index][1] > normalized[index + 1][0] for index in range(len(normalized) - 1)):
            fail("opening_hours", "Time slots on a day cannot overlap")


@management_bp.get("/businesses/<business_id>/listing")
@auth_required({"business_owner", "admin", "super_admin"})
def listing(business_id):
    business = owned_business(business_id)
    model = {"restaurant": Restaurant, "hotel": Hotel, "parking": Parking}.get(
        business.category
    )
    item = model.query.filter_by(business_id=business.id).first() if model else None
    return response(
        item.management_public() if item and model is Parking else item.public() if item else None
    )


@management_bp.get("/businesses/<business_id>/rooms")
@auth_required({"business_owner", "admin", "super_admin"})
def owner_rooms(business_id):
    owned_business(business_id)
    hotel = Hotel.query.filter_by(business_id=business_id).first_or_404()
    return list_response(
        Room.query.filter_by(hotel_id=hotel.id).order_by(Room.name)
    )


@management_bp.patch("/businesses/<business_id>/rooms/<room_id>")
@auth_required({"business_owner", "admin", "super_admin"})
def update_room(business_id, room_id):
    owned_business(business_id)
    hotel = Hotel.query.filter_by(business_id=business_id).first_or_404()
    room = Room.query.filter_by(id=room_id, hotel_id=hotel.id).first_or_404()
    fields = {"name", "description", "capacity", "beds", "bed_type", "amenities", "images", "quantity", "price", "is_active"}
    data = model_payload(Room, fields)
    if "capacity" in data and data["capacity"] < 1:
        fail("capacity", "Capacity must be positive")
    if "quantity" in data and data["quantity"] < 1:
        fail("quantity", "Room count must be positive")
    if "beds" in data and data["beds"] < 1:
        fail("beds", "Bed count must be positive")
    validate_choice_list(data.get("amenities"), HOTEL_AMENITIES, "amenities")
    if data.get("bed_type") and data["bed_type"] not in HOTEL_BED_TYPES:
        fail("bed_type", "Choose a bed type from the partner catalog")
    if "images" in data:
        validate_gallery(data["images"], MEDIA_CATEGORIES["HOTEL"], "images")
    for key, value in data.items():
        setattr(room, key, value)
    db.session.commit()
    return response(room.public())


@management_bp.post("/businesses/<business_id>/menu")
@auth_required({"business_owner", "admin", "super_admin"})
def add_menu(business_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    data = model_payload(
        MenuItem,
        {"category_id", "name", "description", "price", "food_type", "image", "is_available"},
        {"name", "price"},
    )
    validate_menu_category(restaurant, data)
    item = MenuItem(restaurant_id=restaurant.id, **data)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), status=201)


def validate_menu_category(restaurant, data):
    category_id = data.get("category_id")
    if category_id and not MenuCategory.query.filter_by(
        id=category_id, restaurant_id=restaurant.id, is_active=True
    ).first():
        fail("category_id", "Choose an active category for this restaurant")


@management_bp.get("/businesses/<business_id>/menu")
@auth_required({"business_owner", "admin", "super_admin"})
def owner_menu(business_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    return list_response(
        MenuItem.query.filter_by(restaurant_id=restaurant.id).order_by(MenuItem.name)
    )


@management_bp.get("/businesses/<business_id>/menu/categories")
@auth_required({"business_owner", "admin", "super_admin"})
def menu_categories(business_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    return list_response(
        MenuCategory.query.filter_by(restaurant_id=restaurant.id)
        .order_by(MenuCategory.position, MenuCategory.name)
    )


@management_bp.post("/businesses/<business_id>/menu/categories")
@auth_required({"business_owner", "admin", "super_admin"})
def add_menu_category(business_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    data = model_payload(MenuCategory, {"name", "position"}, {"name"})
    if MenuCategory.query.filter(
        MenuCategory.restaurant_id == restaurant.id,
        db.func.lower(MenuCategory.name) == data["name"].lower(),
    ).first():
        raise Conflict("A menu category with this name already exists")
    item = MenuCategory(restaurant_id=restaurant.id, **data)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), status=201)


@management_bp.patch("/businesses/<business_id>/menu/categories/<category_id>")
@auth_required({"business_owner", "admin", "super_admin"})
def update_menu_category(business_id, category_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    item = MenuCategory.query.filter_by(id=category_id, restaurant_id=restaurant.id).first_or_404()
    data = model_payload(MenuCategory, {"name", "position", "is_active"})
    if "name" in data and MenuCategory.query.filter(
        MenuCategory.restaurant_id == restaurant.id,
        MenuCategory.id != item.id,
        db.func.lower(MenuCategory.name) == data["name"].lower(),
    ).first():
        raise Conflict("A menu category with this name already exists")
    for key, value in data.items():
        setattr(item, key, value)
    db.session.commit()
    return response(item.public())


@management_bp.delete("/businesses/<business_id>/menu/categories/<category_id>")
@auth_required({"business_owner", "admin", "super_admin"})
def delete_menu_category(business_id, category_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    item = MenuCategory.query.filter_by(
        id=category_id, restaurant_id=restaurant.id
    ).first_or_404()
    if MenuItem.query.filter_by(category_id=item.id).first():
        raise Conflict("Move or remove menu items before deleting this category")
    db.session.delete(item)
    db.session.commit()
    return response(None, "Menu category deleted")


@management_bp.patch("/businesses/<business_id>/menu/<menu_item_id>")
@auth_required({"business_owner", "admin", "super_admin"})
def update_menu_item(business_id, menu_item_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    item = MenuItem.query.filter_by(id=menu_item_id, restaurant_id=restaurant.id).first_or_404()
    fields = {"category_id", "name", "description", "price", "food_type", "image", "is_available"}
    data = model_payload(MenuItem, fields)
    validate_menu_category(restaurant, data)
    for key, value in data.items():
        setattr(item, key, value)
    db.session.commit()
    return response(item.public())


@management_bp.delete("/businesses/<business_id>/menu/<menu_item_id>")
@auth_required({"business_owner", "admin", "super_admin"})
def delete_menu_item(business_id, menu_item_id):
    owned_business(business_id)
    restaurant = Restaurant.query.filter_by(business_id=business_id).first_or_404()
    item = MenuItem.query.filter_by(
        id=menu_item_id, restaurant_id=restaurant.id
    ).first_or_404()
    db.session.delete(item)
    db.session.commit()
    return response(None, "Menu item deleted")


@management_bp.post("/businesses/<business_id>/rooms")
@auth_required({"business_owner", "admin", "super_admin"})
def add_room(business_id):
    owned_business(business_id)
    hotel = Hotel.query.filter_by(business_id=business_id).first_or_404()
    data = model_payload(
        Room,
        {"name", "description", "capacity", "beds", "bed_type", "amenities", "images", "quantity", "price", "is_active"},
        {"name", "capacity", "quantity", "price"},
    )
    if data["capacity"] < 1 or data["quantity"] < 1 or data.get("beds", 1) < 1:
        raise BadRequest("Capacity, beds and room count must be positive")
    validate_choice_list(data.get("amenities"), HOTEL_AMENITIES, "amenities")
    if data.get("bed_type") and data["bed_type"] not in HOTEL_BED_TYPES:
        fail("bed_type", "Choose a bed type from the partner catalog")
    validate_gallery(data.get("images"), MEDIA_CATEGORIES["HOTEL"], "images")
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
    if status == "confirmed" and item.service_type == "tour_guide":
        if not item.start_time or not item.end_time:
            raise Conflict("A requested tour time is required before confirmation")
        overlapping = Booking.query.filter(
            Booking.service_type == "tour_guide",
            Booking.service_id == item.service_id,
            Booking.id != item.id,
            Booking.status == "confirmed",
            Booking.start_time < item.end_time,
            Booking.end_time > item.start_time,
        ).first()
        if overlapping:
            raise Conflict("This guide already has a confirmed tour during that time")
        from ..models.guide_partner import PartnerGuideAvailability

        profile = PartnerProfile.query.filter_by(id=item.service_id).first()
        availability = PartnerGuideAvailability.query.filter_by(partner_id=item.service_id).first()
        if availability and availability.daily_tour_limit and item.start_time:
            start = aware(item.start_time).astimezone(ZoneInfo("Asia/Kolkata"))
            day_start = datetime.combine(start.date(), datetime.min.time(), tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(timezone.utc)
            day_end = day_start + timedelta(days=1)
            same_day_count = Booking.query.filter(
                Booking.service_type == "tour_guide",
                Booking.service_id == item.service_id,
                Booking.status == "confirmed",
                Booking.start_time >= day_start,
                Booking.start_time < day_end,
                Booking.id != item.id,
            ).count()
            if same_day_count >= availability.daily_tour_limit:
                raise Conflict("The guide has reached the configured daily tour limit")
        if profile and availability and availability.is_paused:
            raise Conflict("This guide has paused new tours")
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
