import re
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import BadRequest, Conflict, NotFound

from .. import response
from ..extensions import db
from ..models import PartnerBusRoute, PartnerBusService, PartnerBusTrip, PartnerBusVehicle
from ..models.partners import PartnerProfile
from ..models.security import Upload
from ..schemas.common import fail, payload
from ..services.partners import access, require_access
from ..utils.api import auth_required
from .management import audit
from .partners import PARTNER_ROLES

bus_partners_bp = Blueprint("bus_partners", __name__, url_prefix="/api/v1")
public_bus_partners_bp = Blueprint("public_bus_partners", __name__, url_prefix="/api/v1")

SERVICE_CATEGORIES = {
    "local_shuttle",
    "kumbh_shuttle",
    "intercity",
    "private_bus",
    "tourist_bus",
    "contract_group",
}
WEEK_DAYS = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
ROUTE_STATUSES = {"draft", "active", "inactive"}
VEHICLE_STATUSES = {"active", "inactive", "maintenance"}
TRIP_STATUSES = {"scheduled", "boarding", "departed", "completed", "cancelled"}


def current_bus_profile():
    profile = PartnerProfile.query.filter_by(user_id=get_jwt_identity()).first()
    if not profile:
        raise NotFound("Complete partner setup first")
    if profile.partner_type != "BUS":
        raise BadRequest("Bus management is only available to bus operators")
    if profile.verification_status == "APPROVED":
        require_access(profile.user_id)
    elif profile.verification_status not in {"DRAFT", "REJECTED", "RESUBMISSION_REQUIRED"}:
        raise Conflict("Bus operations are locked while verification is under review")
    return profile


def only(data, allowed):
    if not isinstance(data, dict):
        fail("_schema", "An object is required")
    if set(data) - allowed:
        fail("_schema", "Unsupported bus management field")


def text(data, current, key, label, required=True, limit=255, default=""):
    value = data[key] if key in data else getattr(current, key, default) if current else default
    if value is None:
        value = ""
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        fail(key, f"{label} is required and must be at most {limit} characters")
    return value.strip()


def positive_int(data, current, key, required=False):
    value = data[key] if key in data else getattr(current, key, None) if current else None
    if value in (None, "") and not required:
        return None
    if isinstance(value, bool):
        fail(key, "Use a positive whole number")
    try:
        number = int(value)
    except (TypeError, ValueError):
        fail(key, "Use a positive whole number")
    if number < 1 or number > 10000 or str(number) != str(value).strip():
        fail(key, "Use a positive whole number no greater than 10000")
    return number


def text_list(data, current, key, allowed=None, limit=30, item_limit=160):
    value = data[key] if key in data else getattr(current, key, []) if current else []
    if not isinstance(value, list) or len(value) > limit:
        fail(key, f"Use a list of up to {limit} values")
    cleaned = []
    for item in value:
        if not isinstance(item, str) or not item.strip() or len(item.strip()) > item_limit:
            fail(key, "Every item must be non-empty text within the supported length")
        item = item.strip()
        if allowed is not None and item not in allowed:
            fail(key, "Choose supported values")
        if item in cleaned:
            fail(key, "Duplicate values are not allowed")
        cleaned.append(item)
    return cleaned


def time_value(data, current, key, required=False):
    value = data[key] if key in data else getattr(current, key, None) if current else None
    if value in (None, "") and not required:
        return None
    if not isinstance(value, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value):
        fail(key, "Use a 24-hour time in HH:MM format")
    return value


def date_value(data, current, key):
    value = data[key] if key in data else getattr(current, key, None) if current else None
    if value in (None, ""):
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        fail(key, "Use a date in YYYY-MM-DD format")


def service_values(data, current=None):
    allowed = {
        "name", "category", "description", "operating_area", "pickup_locations",
        "dropoff_locations", "operating_days", "start_time", "end_time",
        "passenger_capacity", "accessibility_info", "is_kumbh_service",
        "service_start_date", "service_end_date", "is_active",
    }
    only(data, allowed)
    category = text(data, current, "category", "Service category")
    if category not in SERVICE_CATEGORIES:
        fail("category", "Choose a supported service category")
    is_kumbh = data.get("is_kumbh_service", getattr(current, "is_kumbh_service", False) if current else False)
    is_active = data.get("is_active", getattr(current, "is_active", False) if current else False)
    if not isinstance(is_kumbh, bool) or not isinstance(is_active, bool):
        fail("_schema", "Service flags must be boolean")
    start_date = date_value(data, current, "service_start_date")
    end_date = date_value(data, current, "service_end_date")
    if start_date and end_date and end_date < start_date:
        fail("service_end_date", "End date must be on or after the start date")
    return {
        "name": text(data, current, "name", "Service name", limit=160),
        "category": category,
        "description": text(data, current, "description", "Description", False, 2000),
        "operating_area": text(data, current, "operating_area", "Operating area", limit=255),
        "pickup_locations": text_list(data, current, "pickup_locations", limit=30),
        "dropoff_locations": text_list(data, current, "dropoff_locations", limit=30),
        "operating_days": text_list(data, current, "operating_days", WEEK_DAYS, limit=7, item_limit=12),
        "start_time": time_value(data, current, "start_time"),
        "end_time": time_value(data, current, "end_time"),
        "passenger_capacity": positive_int(data, current, "passenger_capacity"),
        "accessibility_info": text(data, current, "accessibility_info", "Accessibility information", False, 500),
        "is_kumbh_service": is_kumbh,
        "service_start_date": start_date,
        "service_end_date": end_date,
        "is_active": is_active,
    }


def route_values(data, current=None, partner_id=None):
    allowed = {
        "service_id", "route_name", "route_code", "start_location", "destination", "stops",
        "departure_time", "estimated_arrival_time", "operating_days", "capacity",
        "pickup_rules", "dropoff_rules", "description", "status",
    }
    only(data, allowed)
    service_id = data.get("service_id", getattr(current, "service_id", None) if current else None)
    if service_id:
        service = PartnerBusService.query.filter_by(id=service_id, partner_id=partner_id).first()
        if not service:
            fail("service_id", "Choose one of your own services")
    route_status = data.get("status", getattr(current, "status", "draft") if current else "draft")
    if route_status not in ROUTE_STATUSES:
        fail("status", "Choose draft, active or inactive")
    start = text(data, current, "start_location", "Starting location", limit=160)
    destination = text(data, current, "destination", "Destination", limit=160)
    if start.casefold() == destination.casefold():
        fail("destination", "Destination must differ from the starting location")
    stops = text_list(data, current, "stops", limit=50)
    normalized_stops = [item.casefold() for item in stops]
    if (
        len(set(normalized_stops)) != len(normalized_stops)
        or start.casefold() in normalized_stops
        or destination.casefold() in normalized_stops
    ):
        fail("stops", "Stops must be unique and different from the route endpoints")
    arrival = time_value(data, current, "estimated_arrival_time")
    departure = time_value(data, current, "departure_time", required=True)
    if arrival and arrival == departure:
        fail("estimated_arrival_time", "Arrival time must differ from departure time")
    return {
        "service_id": service_id,
        "route_name": text(data, current, "route_name", "Route name", limit=160),
        "route_code": text(data, current, "route_code", "Route code", False, 40),
        "start_location": start,
        "destination": destination,
        "stops": stops,
        "departure_time": departure,
        "estimated_arrival_time": arrival,
        "operating_days": text_list(data, current, "operating_days", WEEK_DAYS, limit=7, item_limit=12),
        "capacity": positive_int(data, current, "capacity"),
        "pickup_rules": text(data, current, "pickup_rules", "Pickup rules", False, 500),
        "dropoff_rules": text(data, current, "dropoff_rules", "Drop-off rules", False, 500),
        "description": text(data, current, "description", "Description", False, 2000),
        "status": route_status,
    }


def vehicle_values(data, current=None):
    allowed = {
        "display_name", "vehicle_type", "registration_number", "seating_capacity",
        "amenities", "accessibility_features", "photos", "status",
    }
    only(data, allowed)
    status = data.get("status", getattr(current, "status", "inactive") if current else "inactive")
    if status not in VEHICLE_STATUSES:
        fail("status", "Choose active, inactive or maintenance")
    photos = text_list(data, current, "photos", limit=12, item_limit=500)
    for photo_id in photos:
        upload = db.session.get(Upload, photo_id)
        if (
            not upload
            or upload.owner_id != get_jwt_identity()
            or upload.purpose != "photo"
            or not upload.is_public
        ):
            fail("photos", "Use your own uploaded public vehicle photos")
    amenities = text_list(data, current, "amenities", limit=30, item_limit=80)
    return {
        "display_name": text(data, current, "display_name", "Vehicle display name", limit=120),
        "vehicle_type": text(data, current, "vehicle_type", "Vehicle type", limit=40),
        "registration_number": text(data, current, "registration_number", "Registration number", limit=30),
        "seating_capacity": positive_int(data, current, "seating_capacity", required=True),
        "amenities": amenities,
        "accessibility_features": text(data, current, "accessibility_features", "Accessibility features", False, 500),
        "photos": photos,
        "status": status,
    }


def timestamp_value(data, current, key, required=False):
    value = data[key] if key in data else getattr(current, key, None) if current else None
    if value in (None, "") and not required:
        return None
    if isinstance(value, datetime):
        parsed = value
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    if not isinstance(value, str):
        fail(key, "Use an ISO 8601 date-time with a timezone")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        fail(key, "Use an ISO 8601 date-time with a timezone")
    if parsed.tzinfo is None:
        fail(key, "Include a timezone in the date-time")
    return parsed.astimezone(timezone.utc)


def trip_values(data, current, partner_id):
    allowed = {"route_id", "vehicle_id", "departure_at", "arrival_at", "passenger_capacity", "status"}
    only(data, allowed)
    route_id = data.get("route_id", current.route_id if current else None)
    vehicle_id = data.get("vehicle_id", current.vehicle_id if current else None)
    route = PartnerBusRoute.query.filter_by(id=route_id, partner_id=partner_id).first()
    vehicle = PartnerBusVehicle.query.filter_by(id=vehicle_id, partner_id=partner_id).first()
    if not route or route.status != "active":
        fail("route_id", "Choose one of your active routes")
    if route.service_id:
        service = db.session.get(PartnerBusService, route.service_id)
        if not service or not service.is_active:
            fail("route_id", "The route's associated service must be active")
    if not vehicle or vehicle.status != "active":
        fail("vehicle_id", "Choose one of your active vehicles")
    departure = timestamp_value(data, current, "departure_at", required=True)
    arrival = timestamp_value(data, current, "arrival_at")
    if arrival and arrival <= departure:
        fail("arrival_at", "Arrival must be after departure")
    capacity = positive_int(data, current, "passenger_capacity", required=True)
    if capacity > vehicle.seating_capacity:
        fail("passenger_capacity", "Trip capacity cannot exceed the selected vehicle capacity")
    if route.capacity and capacity > route.capacity:
        fail("passenger_capacity", "Trip capacity cannot exceed the route capacity")
    status = data.get("status", current.status if current else "scheduled")
    if status not in TRIP_STATUSES:
        fail("status", "Choose a supported trip status")
    if current is None and status != "scheduled":
        fail("status", "New trips start as scheduled")
    if current and status != current.status:
        allowed_transitions = {
            "scheduled": {"boarding", "cancelled"},
            "boarding": {"departed", "cancelled"},
            "departed": {"completed"},
            "completed": set(),
            "cancelled": set(),
        }
        if status not in allowed_transitions.get(current.status, set()):
            fail("status", "This trip status transition is not supported")
    return {"route_id": route_id, "vehicle_id": vehicle_id, "departure_at": departure,
            "arrival_at": arrival, "passenger_capacity": capacity, "status": status}, route, vehicle


def ensure_no_vehicle_overlap(values, partner_id, exclude_id=None):
    if values["status"] == "cancelled":
        return
    query = PartnerBusTrip.query.filter(
        PartnerBusTrip.partner_id == partner_id,
        PartnerBusTrip.vehicle_id == values["vehicle_id"],
        PartnerBusTrip.status != "cancelled",
        PartnerBusTrip.departure_at <= (values["arrival_at"] or values["departure_at"]),
    )
    if exclude_id:
        query = query.filter(PartnerBusTrip.id != exclude_id)
    rows = query.all()
    for row in rows:
        row_end = row.arrival_at or row.departure_at + timedelta(seconds=1)
        row_start = row.departure_at
        if row_start.tzinfo is None:
            row_start = row_start.replace(tzinfo=timezone.utc)
        if row_end.tzinfo is None:
            row_end = row_end.replace(tzinfo=timezone.utc)
        incoming_start = values["departure_at"]
        incoming_end = values["arrival_at"] or incoming_start + timedelta(seconds=1)
        if incoming_end > row_start and row_end > incoming_start:
            raise Conflict("This vehicle already has an overlapping trip")


def trip_row(trip):
    route = db.session.get(PartnerBusRoute, trip.route_id)
    vehicle = db.session.get(PartnerBusVehicle, trip.vehicle_id)
    return trip.management_public(route, vehicle)


@bus_partners_bp.get("/partners/me/bus/services")
@auth_required(PARTNER_ROLES)
def list_services():
    profile = current_bus_profile()
    return response([item.public() for item in PartnerBusService.query.filter_by(partner_id=profile.id).order_by(PartnerBusService.created_at.desc())])


@bus_partners_bp.post("/partners/me/bus/services")
@auth_required(PARTNER_ROLES)
def create_service():
    profile = current_bus_profile()
    data = payload()
    item = PartnerBusService(partner_id=profile.id, **service_values(data))
    db.session.add(item)
    audit("bus.service.created", item.id)
    db.session.commit()
    return response(item.public(), "Transport service saved", 201)


@bus_partners_bp.patch("/partners/me/bus/services/<item_id>")
@auth_required(PARTNER_ROLES)
def update_service(item_id):
    profile = current_bus_profile()
    item = PartnerBusService.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    for key, value in service_values(payload(), item).items():
        setattr(item, key, value)
    audit("bus.service.updated", item.id)
    db.session.commit()
    return response(item.public())


@bus_partners_bp.delete("/partners/me/bus/services/<item_id>")
@auth_required(PARTNER_ROLES)
def delete_service(item_id):
    profile = current_bus_profile()
    item = PartnerBusService.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    if PartnerBusRoute.query.filter_by(service_id=item.id).first():
        raise Conflict("Remove or reassign this service's routes first")
    db.session.delete(item)
    audit("bus.service.deleted", item_id)
    db.session.commit()
    return response({"deleted": True})


@bus_partners_bp.get("/partners/me/bus/routes")
@auth_required(PARTNER_ROLES)
def list_routes():
    profile = current_bus_profile()
    return response([item.public() for item in PartnerBusRoute.query.filter_by(partner_id=profile.id).order_by(PartnerBusRoute.created_at.desc())])


@bus_partners_bp.post("/partners/me/bus/routes")
@auth_required(PARTNER_ROLES)
def create_route():
    profile = current_bus_profile()
    item = PartnerBusRoute(partner_id=profile.id, **route_values(payload(), partner_id=profile.id))
    db.session.add(item)
    audit("bus.route.created", item.id)
    db.session.commit()
    return response(item.public(), "Bus route saved", 201)


@bus_partners_bp.patch("/partners/me/bus/routes/<item_id>")
@auth_required(PARTNER_ROLES)
def update_route(item_id):
    profile = current_bus_profile()
    item = PartnerBusRoute.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    for key, value in route_values(payload(), item, profile.id).items():
        setattr(item, key, value)
    audit("bus.route.updated", item.id)
    db.session.commit()
    return response(item.public())


@bus_partners_bp.delete("/partners/me/bus/routes/<item_id>")
@auth_required(PARTNER_ROLES)
def delete_route(item_id):
    profile = current_bus_profile()
    item = PartnerBusRoute.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    if PartnerBusTrip.query.filter_by(route_id=item.id).first():
        raise Conflict("This route has trip records and cannot be deleted")
    db.session.delete(item)
    audit("bus.route.deleted", item_id)
    db.session.commit()
    return response({"deleted": True})


@bus_partners_bp.get("/partners/me/bus/vehicles")
@auth_required(PARTNER_ROLES)
def list_vehicles():
    profile = current_bus_profile()
    return response([item.management_public() for item in PartnerBusVehicle.query.filter_by(partner_id=profile.id).order_by(PartnerBusVehicle.created_at.desc())])


@bus_partners_bp.post("/partners/me/bus/vehicles")
@auth_required(PARTNER_ROLES)
def create_vehicle():
    profile = current_bus_profile()
    item = PartnerBusVehicle(partner_id=profile.id, **vehicle_values(payload()))
    db.session.add(item)
    audit("bus.vehicle.created", item.id)
    db.session.commit()
    return response(item.management_public(), "Vehicle saved", 201)


@bus_partners_bp.patch("/partners/me/bus/vehicles/<item_id>")
@auth_required(PARTNER_ROLES)
def update_vehicle(item_id):
    profile = current_bus_profile()
    item = PartnerBusVehicle.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    for key, value in vehicle_values(payload(), item).items():
        setattr(item, key, value)
    audit("bus.vehicle.updated", item.id)
    db.session.commit()
    return response(item.management_public())


@bus_partners_bp.delete("/partners/me/bus/vehicles/<item_id>")
@auth_required(PARTNER_ROLES)
def delete_vehicle(item_id):
    profile = current_bus_profile()
    item = PartnerBusVehicle.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    if PartnerBusTrip.query.filter_by(vehicle_id=item.id).first():
        raise Conflict("This vehicle has trip records and cannot be deleted")
    db.session.delete(item)
    audit("bus.vehicle.deleted", item_id)
    db.session.commit()
    return response({"deleted": True})


@bus_partners_bp.get("/partners/me/bus/trips")
@auth_required(PARTNER_ROLES)
def list_trips():
    profile = current_bus_profile()
    return response([trip_row(item) for item in PartnerBusTrip.query.filter_by(partner_id=profile.id).order_by(PartnerBusTrip.departure_at.desc())])


@bus_partners_bp.post("/partners/me/bus/trips")
@auth_required(PARTNER_ROLES)
def create_trip():
    profile = current_bus_profile()
    values, route, vehicle = trip_values(payload(), None, profile.id)
    ensure_no_vehicle_overlap(values, profile.id)
    item = PartnerBusTrip(partner_id=profile.id, **values)
    db.session.add(item)
    audit("bus.trip.created", item.id)
    db.session.commit()
    return response(item.management_public(route, vehicle), "Scheduled trip saved", 201)


@bus_partners_bp.patch("/partners/me/bus/trips/<item_id>")
@auth_required(PARTNER_ROLES)
def update_trip(item_id):
    profile = current_bus_profile()
    item = PartnerBusTrip.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    data = payload()
    if item.status in {"completed", "cancelled"}:
        raise Conflict("Completed and cancelled trips are locked")
    if item.status == "departed" and set(data) - {"status"}:
        raise Conflict("A departed trip only accepts its completion status")
    values, route, vehicle = trip_values(data, item, profile.id)
    ensure_no_vehicle_overlap(values, profile.id, exclude_id=item.id)
    for key, value in values.items():
        setattr(item, key, value)
    audit("bus.trip.updated", item.id)
    db.session.commit()
    return response(item.management_public(route, vehicle))


@bus_partners_bp.delete("/partners/me/bus/trips/<item_id>")
@auth_required(PARTNER_ROLES)
def delete_trip(item_id):
    profile = current_bus_profile()
    item = PartnerBusTrip.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    if item.status != "scheduled":
        raise Conflict("Only scheduled trips may be removed; update other trip states")
    db.session.delete(item)
    audit("bus.trip.deleted", item.id)
    db.session.commit()
    return response({"deleted": True})


def public_profiles():
    for profile in PartnerProfile.query.filter_by(partner_type="BUS", verification_status="APPROVED"):
        if access(profile)["allowed"]:
            yield profile


def paged_public_rows(rows):
    from ..utils.api import pagination_params

    page, limit = pagination_params()
    if page is None:
        raise BadRequest("Invalid pagination")
    return response(
        rows[(page - 1) * limit : page * limit],
        pagination={
            "page": page,
            "limit": limit,
            "total": len(rows),
            "total_pages": (len(rows) + limit - 1) // limit,
        },
    )


@public_bus_partners_bp.get("/bus-partner-services")
def public_services():
    rows = []
    for profile in public_profiles():
        for item in PartnerBusService.query.filter_by(partner_id=profile.id, is_active=True):
            rows.append({
                **item.public(),
                "operator_name": profile.common.get("business_name"),
                "verification_status": "APPROVED",
            })
    return paged_public_rows(rows)


@public_bus_partners_bp.get("/bus/partner-routes")
@public_bus_partners_bp.get("/bus-partner-routes")
def public_routes():
    rows = []
    for profile in public_profiles():
        for item in PartnerBusRoute.query.filter_by(partner_id=profile.id, status="active"):
            service = db.session.get(PartnerBusService, item.service_id) if item.service_id else None
            if item.service_id and (not service or not service.is_active):
                continue
            rows.append({
                **item.public(),
                "operator_name": profile.common.get("business_name"),
                "service_category": service.category if service else None,
                "verification_status": "APPROVED",
            })
    search = request.args.get("q", "").strip().casefold()
    if search:
        rows = [
            row for row in rows
            if search in " ".join(
                str(row.get(key, "")) for key in ("route_name", "route_code", "start_location", "destination", "operator_name", "service_category")
            ).casefold()
        ]
    return paged_public_rows(rows)


@public_bus_partners_bp.get("/bus/partner-routes/<route_id>")
def public_route_detail(route_id):
    item = db.session.get(PartnerBusRoute, route_id)
    profile = db.session.get(PartnerProfile, item.partner_id) if item else None
    if (
        not item
        or item.status != "active"
        or not profile
        or profile.partner_type != "BUS"
        or profile.verification_status != "APPROVED"
        or not access(profile)["allowed"]
    ):
        raise NotFound()
    service = db.session.get(PartnerBusService, item.service_id) if item.service_id else None
    if item.service_id and (not service or not service.is_active):
        raise NotFound()
    return response({
        **item.public(),
        "operator_name": profile.common.get("business_name"),
        "service_category": service.category if service else None,
        "verification_status": "APPROVED",
    })


@public_bus_partners_bp.get("/bus-partner-trips")
def public_trips():
    rows = []
    for profile in public_profiles():
        trips = PartnerBusTrip.query.filter(
            PartnerBusTrip.partner_id == profile.id,
            PartnerBusTrip.status == "scheduled",
            PartnerBusTrip.departure_at > datetime.now(timezone.utc),
        ).order_by(PartnerBusTrip.departure_at)
        for item in trips:
            route = db.session.get(PartnerBusRoute, item.route_id)
            vehicle = db.session.get(PartnerBusVehicle, item.vehicle_id)
            if route and route.status == "active" and vehicle and vehicle.status == "active":
                service = db.session.get(PartnerBusService, route.service_id) if route.service_id else None
                if route.service_id and (not service or not service.is_active):
                    continue
                rows.append({
                    **item.public(route, vehicle),
                    "operator_name": profile.common.get("business_name"),
                    "verification_status": "APPROVED",
                })
    return paged_public_rows(rows)
