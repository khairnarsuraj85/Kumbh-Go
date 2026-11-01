import re
from datetime import date, datetime, time, timedelta, timezone

from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import BadRequest, Conflict, NotFound

from .. import response
from ..extensions import db
from ..models.guide_partner import PartnerGuideAvailability, PartnerGuideTour
from ..models.partners import PartnerProfile
from ..models.security import Upload
from ..schemas.common import fail, payload
from ..services.partner_catalog import (
    COMMON_FIELDS,
    GUIDE_LANGUAGES,
    GUIDE_PRICING_UNITS,
    GUIDE_SERVICE_CATEGORIES,
    GUIDE_TOUR_TYPES,
    ROLE_DATA,
)
from ..services.partners import access, require_access
from ..services.notifications import notify
from ..utils.api import auth_required, pagination_params
from .management import audit
from .partners import PARTNER_ROLES, public as partner_public, validate_fields

guide_partners_bp = Blueprint("guide_partners", __name__, url_prefix="/api/v1")
public_guides_bp = Blueprint("public_guides", __name__, url_prefix="/api/v1")

WEEK_DAYS = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
EDITABLE = {"DRAFT", "REJECTED", "RESUBMISSION_REQUIRED"}
PUBLIC_GUIDE_FIELDS = {
    "guide_name", "introduction", "biography", "operating_area",
    "service_locations", "languages", "years_experience",
    "specializations", "service_categories",
}


def guide_profile(*, read_only=False):
    profile = PartnerProfile.query.filter_by(user_id=get_jwt_identity()).first()
    if not profile:
        raise NotFound("Complete partner setup first")
    if profile.partner_type != "TOUR_GUIDE":
        raise BadRequest("Guide management is only available to Tourist Guide partners")
    if profile.verification_status == "APPROVED":
        require_access(profile.user_id)
    elif profile.verification_status not in EDITABLE:
        if not read_only or profile.verification_status not in {"PENDING", "UNDER_REVIEW", "SUSPENDED"}:
            raise Conflict("Guide management is locked while verification is under review")
    return profile


def _only(data, allowed):
    if not isinstance(data, dict):
        fail("_schema", "A JSON object is required")
    if set(data) - allowed:
        fail("_schema", "Unsupported guide management field")


def _value(data, current, key, default=None):
    return data[key] if key in data else getattr(current, key, default) if current else default


def _text(data, current, key, label, *, required=True, limit=500, default=""):
    value = _value(data, current, key, default)
    if value is None:
        value = ""
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        fail(key, f"{label} is required and must be at most {limit} characters")
    return value.strip()


def _integer(data, current, key, *, required=False, minimum=1, maximum=10000):
    value = _value(data, current, key)
    if value in (None, "") and not required:
        return None
    if isinstance(value, bool):
        fail(key, "Use a whole number")
    try:
        result = int(value)
    except (TypeError, ValueError):
        fail(key, "Use a whole number")
    if result < minimum or result > maximum or str(result) != str(value).strip():
        fail(key, f"Use a whole number from {minimum} to {maximum}")
    return result


def _text_list(data, current, key, *, allowed=None, required=False, limit=30, item_limit=240):
    values = _value(data, current, key, [])
    if not isinstance(values, list) or len(values) > limit:
        fail(key, f"Use a list of up to {limit} values")
    cleaned = []
    for value in values:
        if not isinstance(value, str) or not value.strip() or len(value.strip()) > item_limit:
            fail(key, "Every item must be non-empty text within the supported length")
        value = value.strip()
        if allowed is not None and value not in allowed:
            fail(key, "Choose supported options")
        if value in cleaned:
            fail(key, "Duplicate values are not allowed")
        cleaned.append(value)
    if required and not cleaned:
        fail(key, "Choose at least one value")
    return cleaned


def _date(data, current, key):
    value = _value(data, current, key)
    if value in (None, ""):
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        fail(key, "Use a date in YYYY-MM-DD format")


def _time(value, key):
    if not isinstance(value, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value):
        fail(key, "Use a 24-hour time in HH:MM format")
    return time.fromisoformat(value)


def _bool(data, current, key, default=False):
    value = _value(data, current, key, default)
    if not isinstance(value, bool):
        fail(key, "Use true or false")
    return value


def _owned_photo(profile, photo_id, key):
    if photo_id in (None, ""):
        return None
    if not isinstance(photo_id, str):
        fail(key, "Choose a public photo uploaded by your account")
    upload = db.session.get(Upload, photo_id)
    if not upload or upload.owner_id != profile.user_id or upload.purpose != "photo" or not upload.is_public:
        fail(key, "Choose a public photo uploaded by your account")
    return upload.id


def _tour_values(data, current, profile):
    allowed = {
        "title", "short_description", "description", "category", "start_location",
        "meeting_point", "end_location", "itinerary", "duration_minutes", "languages",
        "min_group_size", "max_group_size", "tour_type", "accessibility_info",
        "family_friendly", "senior_friendly", "included_services", "excluded_services",
        "visitor_instructions", "cancellation_policy", "cover_photo_id", "photos",
        "pricing_unit", "price_rupees", "is_starting_price", "additional_fees",
        "is_kumbh_tour", "service_start_date", "service_end_date", "walking_distance_km",
        "status",
    }
    _only(data, allowed)
    category = _text(data, current, "category", "Tour category", limit=40)
    if category not in GUIDE_SERVICE_CATEGORIES:
        fail("category", "Choose a supported tour category")
    tour_type = _text(data, current, "tour_type", "Tour type", limit=20)
    if tour_type not in GUIDE_TOUR_TYPES:
        fail("tour_type", "Choose a supported tour type")
    pricing_unit = _text(data, current, "pricing_unit", "Pricing unit", limit=20)
    if pricing_unit not in GUIDE_PRICING_UNITS:
        fail("pricing_unit", "Choose a supported pricing unit")
    status = _value(data, current, "status", "draft")
    if status not in {"draft", "published", "archived"}:
        fail("status", "Choose draft, published or archived")

    itinerary = _text_list(data, current, "itinerary", limit=30, item_limit=240)
    languages = _text_list(
        data, current, "languages", allowed=set(GUIDE_LANGUAGES), required=True, limit=8, item_limit=10
    )
    included = _text_list(data, current, "included_services", limit=30, item_limit=160)
    excluded = _text_list(data, current, "excluded_services", limit=30, item_limit=160)
    minimum = _integer(data, current, "min_group_size", required=True, maximum=1000)
    maximum = _integer(data, current, "max_group_size", maximum=1000)
    if maximum is not None and maximum < minimum:
        fail("max_group_size", "Maximum group size must be at least the minimum")

    price = _integer(data, current, "price_rupees", minimum=0, maximum=500000)
    if pricing_unit == "custom_quote":
        price = None
    elif price is None:
        fail("price_rupees", "Enter a price for this pricing unit")
    is_starting = _bool(data, current, "is_starting_price")
    if pricing_unit == "custom_quote" and is_starting:
        fail("is_starting_price", "Custom quotations do not have a starting price")

    start_date = _date(data, current, "service_start_date")
    end_date = _date(data, current, "service_end_date")
    if start_date and end_date and end_date < start_date:
        fail("service_end_date", "End date must be on or after the start date")

    distance = _value(data, current, "walking_distance_km")
    if distance in (None, ""):
        distance = None
    else:
        if isinstance(distance, bool):
            fail("walking_distance_km", "Use a non-negative distance in kilometres")
        try:
            distance = float(distance)
        except (ValueError, TypeError):
            fail("walking_distance_km", "Use a non-negative distance in kilometres")
        if distance < 0 or distance > 100 or not distance < float("inf"):
            fail("walking_distance_km", "Use a non-negative distance up to 100 km")

    cover_id = _value(data, current, "cover_photo_id")
    cover_id = _owned_photo(profile, cover_id, "cover_photo_id")
    photo_ids = _text_list(data, current, "photos", limit=12, item_limit=36)
    for photo_id in photo_ids:
        _owned_photo(profile, photo_id, "photos")

    values = {
        "title": _text(data, current, "title", "Tour title", limit=160),
        "short_description": _text(data, current, "short_description", "Short description", limit=280),
        "description": _text(data, current, "description", "Description", required=False, limit=5000),
        "category": category,
        "start_location": _text(data, current, "start_location", "Starting location", limit=160),
        "meeting_point": _text(data, current, "meeting_point", "Meeting point", limit=255),
        "end_location": _text(data, current, "end_location", "End location", required=False, limit=160),
        "itinerary": itinerary,
        "duration_minutes": _integer(data, current, "duration_minutes", required=True, maximum=1440),
        "languages": languages,
        "min_group_size": minimum,
        "max_group_size": maximum,
        "tour_type": tour_type,
        "accessibility_info": _text(data, current, "accessibility_info", "Accessibility information", required=False, limit=1000),
        "family_friendly": _bool(data, current, "family_friendly"),
        "senior_friendly": _bool(data, current, "senior_friendly"),
        "included_services": included,
        "excluded_services": excluded,
        "visitor_instructions": _text(data, current, "visitor_instructions", "Visitor instructions", required=False, limit=5000),
        "cancellation_policy": _text(data, current, "cancellation_policy", "Cancellation policy", required=False, limit=1000),
        "cover_photo_id": cover_id,
        "photos": photo_ids,
        "pricing_unit": pricing_unit,
        "price_rupees": price,
        "is_starting_price": is_starting,
        "additional_fees": _text(data, current, "additional_fees", "Additional fees", required=False, limit=500),
        "is_kumbh_tour": _bool(data, current, "is_kumbh_tour"),
        "service_start_date": start_date,
        "service_end_date": end_date,
        "walking_distance_km": distance,
        "status": status,
    }
    if values["status"] == "published":
        _validate_publish(values, profile)
    return values


def _validate_publish(values, profile):
    required = ("title", "short_description", "category", "start_location", "meeting_point")
    if any(not values.get(key) for key in required) or not values["languages"] or not values["duration_minutes"]:
        fail("status", "Complete the tour details before publishing")
    if profile.verification_status != "APPROVED" or not access(profile)["allowed"]:
        raise Conflict("A verified guide with an active subscription is required to publish tours")


def _availability_values(data, current=None):
    allowed = {
        "weekly_hours", "unavailable_dates", "daily_tour_limit", "max_participants",
        "service_start_date", "service_end_date", "is_paused",
    }
    _only(data, allowed)
    hours = _value(data, current, "weekly_hours", {})
    if not isinstance(hours, dict) or set(hours) - WEEK_DAYS:
        fail("weekly_hours", "Use weekday names with configured time ranges")
    normalized = {}
    for day, ranges in hours.items():
        if not isinstance(ranges, list) or len(ranges) > 3:
            fail("weekly_hours", "Use up to three time ranges per day")
        normalized_ranges = []
        for interval in ranges:
            if not isinstance(interval, list) or len(interval) != 2:
                fail("weekly_hours", "Each range must have a start and end time")
            start, end = _time(interval[0], "weekly_hours"), _time(interval[1], "weekly_hours")
            if end <= start:
                fail("weekly_hours", "End time must be later than start time")
            normalized_ranges.append([start.strftime("%H:%M"), end.strftime("%H:%M")])
        normalized_ranges.sort()
        for previous, following in zip(normalized_ranges, normalized_ranges[1:]):
            if _time(previous[1], "weekly_hours") > _time(following[0], "weekly_hours"):
                fail("weekly_hours", "Time ranges must not overlap")
        normalized[day] = normalized_ranges

    unavailable = _value(data, current, "unavailable_dates", [])
    if not isinstance(unavailable, list) or len(unavailable) > 366:
        fail("unavailable_dates", "Use up to 366 unavailable dates")
    dates = []
    for item in unavailable:
        try:
            value = date.fromisoformat(item)
        except (TypeError, ValueError):
            fail("unavailable_dates", "Use dates in YYYY-MM-DD format")
        rendered = value.isoformat()
        if rendered in dates:
            fail("unavailable_dates", "Remove duplicate dates")
        dates.append(rendered)
    dates.sort()
    start = _date(data, current, "service_start_date")
    end = _date(data, current, "service_end_date")
    if start and end and end < start:
        fail("service_end_date", "End date must be on or after the start date")
    return {
        "weekly_hours": normalized,
        "unavailable_dates": dates,
        "daily_tour_limit": _integer(data, current, "daily_tour_limit", maximum=50),
        "max_participants": _integer(data, current, "max_participants", maximum=1000),
        "service_start_date": start,
        "service_end_date": end,
        "is_paused": _bool(data, current, "is_paused"),
    }


def _tour_management_public(tour):
    data = tour.management_public()
    data["service_start_date"] = tour.service_start_date.isoformat() if tour.service_start_date else None
    data["service_end_date"] = tour.service_end_date.isoformat() if tour.service_end_date else None
    return data


def _tour_public(tour):
    data = tour.public()
    data["service_start_date"] = tour.service_start_date.isoformat() if tour.service_start_date else None
    data["service_end_date"] = tour.service_end_date.isoformat() if tour.service_end_date else None
    data["cover_photo"] = f"/api/v1/uploads/{tour.cover_photo_id}" if tour.cover_photo_id else None
    data["photos"] = [f"/api/v1/uploads/{item}" for item in tour.photos]
    return data


@guide_partners_bp.get("/partners/me/guide/profile")
@auth_required(PARTNER_ROLES)
def get_guide_profile():
    profile = guide_profile(read_only=True)
    return response(partner_public(profile))


@guide_partners_bp.put("/partners/me/guide/profile")
@auth_required(PARTNER_ROLES)
def update_guide_profile():
    profile = guide_profile()
    data = payload()
    if not isinstance(data, dict) or set(data) - {"details", "profile_photo"}:
        fail("_schema", "Only public guide profile details and profile photo can be updated")
    if not data:
        fail("_schema", "Provide profile details to update")

    if "details" in data:
        incoming = data["details"]
        if not isinstance(incoming, dict) or set(incoming) - PUBLIC_GUIDE_FIELDS:
            fail("details", "Only public guide profile fields can be updated")
        details = {**(profile.details or {}), **incoming}
        validate_fields(
            details,
            ROLE_DATA["TOUR_GUIDE"][2],
            required=profile.verification_status == "APPROVED",
            role="TOUR_GUIDE",
        )
        profile.details = details

    if "profile_photo" in data:
        photo = data["profile_photo"]
        if photo is not None and not isinstance(photo, str):
            fail("profile_photo", "Use a public photo uploaded by your account")
        validate_fields({"profile_photo": photo or ""}, COMMON_FIELDS, role="TOUR_GUIDE")
        common = dict(profile.common or {})
        if photo:
            common["profile_photo"] = photo
        else:
            common.pop("profile_photo", None)
        profile.common = common

    audit("guide.profile.updated", profile.id)
    db.session.commit()
    return response(partner_public(profile), "Guide profile saved")


@guide_partners_bp.get("/partners/me/guide/tours")
@auth_required(PARTNER_ROLES)
def list_tours():
    profile = guide_profile(read_only=True)
    rows = PartnerGuideTour.query.filter_by(partner_id=profile.id).order_by(PartnerGuideTour.created_at.desc()).all()
    return response([_tour_management_public(item) for item in rows])


@guide_partners_bp.post("/partners/me/guide/tours")
@auth_required(PARTNER_ROLES)
def create_tour():
    profile = guide_profile()
    data = payload()
    item = PartnerGuideTour(partner_id=profile.id, **_tour_values(data, None, profile))
    db.session.add(item)
    audit("guide.tour.created", item.id)
    db.session.commit()
    return response(_tour_management_public(item), "Tour saved", 201)


@guide_partners_bp.patch("/partners/me/guide/tours/<item_id>")
@auth_required(PARTNER_ROLES)
def update_tour(item_id):
    profile = guide_profile()
    item = PartnerGuideTour.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    values = _tour_values(payload(), item, profile)
    for key, value in values.items():
        setattr(item, key, value)
    audit("guide.tour.updated", item.id)
    db.session.commit()
    return response(_tour_management_public(item))


@guide_partners_bp.delete("/partners/me/guide/tours/<item_id>")
@auth_required(PARTNER_ROLES)
def archive_tour(item_id):
    profile = guide_profile()
    item = PartnerGuideTour.query.filter_by(id=item_id, partner_id=profile.id).first_or_404()
    item.status = "archived"
    audit("guide.tour.archived", item.id)
    db.session.commit()
    return response({"archived": True})


@guide_partners_bp.get("/partners/me/guide/availability")
@auth_required(PARTNER_ROLES)
def get_availability():
    profile = guide_profile(read_only=True)
    item = PartnerGuideAvailability.query.filter_by(partner_id=profile.id).first()
    return response(item.management_public() if item else None)


@guide_partners_bp.put("/partners/me/guide/availability")
@auth_required(PARTNER_ROLES)
def save_availability():
    profile = guide_profile()
    data = payload()
    item = PartnerGuideAvailability.query.filter_by(partner_id=profile.id).first()
    values = _availability_values(data, item)
    if item is None:
        item = PartnerGuideAvailability(partner_id=profile.id, **values)
        db.session.add(item)
    else:
        for key, value in values.items():
            setattr(item, key, value)
    audit("guide.availability.updated", item.id)
    db.session.commit()
    return response(item.management_public(), "Configured availability saved")


def _public_guide(profile):
    details = profile.details or {}
    tours = PartnerGuideTour.query.filter_by(partner_id=profile.id, status="published").order_by(PartnerGuideTour.created_at.desc()).all()
    availability = PartnerGuideAvailability.query.filter_by(partner_id=profile.id).first()
    profile_photo = (profile.common or {}).get("profile_photo")
    return {
        "id": profile.id,
        "name": details.get("guide_name") or (profile.common or {}).get("full_name"),
        "business_name": (profile.common or {}).get("business_name"),
        "description": details.get("introduction"),
        "biography": details.get("biography", ""),
        "profile_photo": f"/api/v1/uploads/{profile_photo}" if profile_photo else None,
        "operating_area": details.get("operating_area"),
        "service_locations": details.get("service_locations", []),
        "languages": details.get("languages", []),
        "years_experience": int(details["years_experience"]) if str(details.get("years_experience", "")).isdigit() else None,
        "specializations": details.get("specializations", []),
        "service_categories": details.get("service_categories", []),
        "verification_status": profile.verification_status,
        "verified_badge": profile.verification_status == "APPROVED",
        "availability": availability.public() if availability else None,
        "tours": [_tour_public(tour) for tour in tours],
    }


def _public_profiles():
    return [
        profile
        for profile in PartnerProfile.query.filter_by(partner_type="TOUR_GUIDE", verification_status="APPROVED").all()
        if access(profile)["allowed"]
    ]


@public_guides_bp.get("/guides")
def public_guides():
    page, limit = pagination_params()
    if page is None:
        raise BadRequest("Invalid pagination")
    query = request.args
    search = query.get("q", "").strip().casefold()
    location = query.get("location", "").strip().casefold()
    language = query.get("language", "").strip()
    category = query.get("category", "").strip()
    tour_type = query.get("tour_type", "").strip()
    try:
        min_price = int(query["min_price"]) if query.get("min_price") else None
        max_price = int(query["max_price"]) if query.get("max_price") else None
        duration = int(query["duration_minutes"]) if query.get("duration_minutes") else None
    except ValueError:
        raise BadRequest("Price and duration filters must be whole numbers")
    if min_price is not None and min_price < 0 or max_price is not None and max_price < 0:
        raise BadRequest("Price filters must be non-negative")
    if min_price is not None and max_price is not None and max_price < min_price:
        raise BadRequest("Maximum price must not be lower than minimum price")
    if duration is not None and duration < 1:
        raise BadRequest("Duration must be a positive number of minutes")
    if tour_type and tour_type not in GUIDE_TOUR_TYPES:
        raise BadRequest("Unsupported tour type filter")

    rows = []
    for profile in _public_profiles():
        item = _public_guide(profile)
        matching_tours = [
            tour for tour in item["tours"]
            if (not category or tour["category"] == category)
            and (not language or language in tour["languages"])
            and (not tour_type or tour["tour_type"] == tour_type)
            and (duration is None or tour["duration_minutes"] <= duration)
            and (min_price is None or tour["price_rupees"] is not None and tour["price_rupees"] >= min_price)
            and (max_price is None or tour["price_rupees"] is not None and tour["price_rupees"] <= max_price)
        ]
        if (category or language or tour_type or duration or min_price is not None or max_price is not None) and not matching_tours:
            continue
        item["tours"] = matching_tours
        haystack = " ".join([
            str(item.get("name", "")), str(item.get("description", "")),
            str(item.get("biography", "")), str(item.get("operating_area", "")),
            " ".join(item.get("service_locations", [])),
            " ".join(tour.get("title", "") + " " + tour.get("short_description", "") for tour in matching_tours),
        ]).casefold()
        if search and search not in haystack:
            continue
        if location and location not in haystack:
            continue
        rows.append(item)
    total = len(rows)
    start = (page - 1) * limit
    return response(rows[start : start + limit], pagination={
        "page": page,
        "limit": limit,
        "total": total,
        "total_pages": (total + limit - 1) // limit,
    })


@public_guides_bp.get("/guides/<guide_id>")
def public_guide_detail(guide_id):
    profile = PartnerProfile.query.filter_by(
        id=guide_id, partner_type="TOUR_GUIDE", verification_status="APPROVED"
    ).first()
    if not profile or not access(profile)["allowed"]:
        raise NotFound("Guide not found")
    return response(_public_guide(profile))


def _parse_request_time(value):
    if not isinstance(value, str):
        fail("requested_start", "Use an ISO-8601 date and time with timezone")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        fail("requested_start", "Use an ISO-8601 date and time with timezone")
    if parsed.tzinfo is None:
        fail("requested_start", "Include a timezone")
    parsed = parsed.astimezone(timezone.utc)
    if parsed <= datetime.now(timezone.utc):
        fail("requested_start", "Choose a future date and time")
    return parsed


def validate_request_availability(profile, tour, starts, participants):
    availability = PartnerGuideAvailability.query.filter_by(partner_id=profile.id).first()
    local_start = starts.astimezone(timezone(timedelta(hours=5, minutes=30)))
    day = local_start.date()
    if tour.service_start_date and day < tour.service_start_date or tour.service_end_date and day > tour.service_end_date:
        fail("requested_start", "The tour is outside its configured service dates")
    if tour.max_group_size and participants > tour.max_group_size:
        fail("participants", "This tour's configured group size is smaller")
    if availability:
        if availability.is_paused:
            raise BadRequest("This guide is temporarily not accepting inquiries")
        if availability.service_start_date and day < availability.service_start_date or availability.service_end_date and day > availability.service_end_date:
            fail("requested_start", "The guide is outside the configured service dates")
        if day.isoformat() in (availability.unavailable_dates or []):
            fail("requested_start", "The guide marked this date unavailable")
        if availability.max_participants and participants > availability.max_participants:
            fail("participants", "The requested group is larger than this guide's configured limit")
        configured_week = availability.weekly_hours or {}
        day_key = day.strftime("%A").lower()
        ranges = configured_week.get(day_key)
        if configured_week and not ranges:
            fail("requested_start", "The guide has not configured hours on that weekday")
        if ranges:
            requested_time = local_start.timetz().replace(tzinfo=None)
            requested_end = (local_start + timedelta(minutes=tour.duration_minutes)).timetz().replace(tzinfo=None)
            if not any(_time(start, "requested_start") <= requested_time and requested_end <= _time(end, "requested_start") for start, end in ranges):
                fail("requested_start", "The requested time falls outside the guide's configured hours")
    return starts + timedelta(minutes=tour.duration_minutes)


def create_guide_request(profile, data):
    allowed = {"message", "tour_id", "requested_start", "participants", "preferred_language"}
    _only(data, allowed)
    if not set(data) >= {"tour_id", "requested_start", "participants"}:
        fail("_schema", "Choose a tour, requested start time and participant count")
    tour_id = data["tour_id"]
    if not isinstance(tour_id, str):
        fail("tour_id", "Choose a published tour")
    tour = PartnerGuideTour.query.filter_by(
        id=tour_id, partner_id=profile.id, status="published"
    ).first()
    if not tour:
        raise NotFound("Published tour not found")
    participants = data["participants"]
    if isinstance(participants, bool) or not isinstance(participants, int) or not 1 <= participants <= 1000:
        fail("participants", "Use a whole participant count from 1 to 1000")
    if participants < tour.min_group_size:
        fail("participants", "The requested group is smaller than this tour's configured minimum")
    message = data.get("message", "")
    if not isinstance(message, str) or len(message.strip()) > 1000:
        fail("message", "Use a message of up to 1000 characters")
    language = data.get("preferred_language", "")
    if language and (not isinstance(language, str) or language not in tour.languages):
        fail("preferred_language", "Choose a language supported by this tour")
    starts = _parse_request_time(data["requested_start"])
    ends = validate_request_availability(profile, tour, starts, participants)
    from ..models import Booking

    booking = Booking(
        user_id=get_jwt_identity(),
        service_type="tour_guide",
        service_id=profile.id,
        status="pending",
        start_time=starts,
        end_time=ends,
        booking_metadata={
            "message": message.strip(),
            "tour_id": tour.id,
            "tour_title": tour.title,
            "participants": participants,
            "preferred_language": language or None,
            "request_type": "inquiry",
        },
    )
    db.session.add(booking)
    notify(profile.user_id, "New guide tour inquiry", f"A visitor asked about {tour.title}.")
    audit("guide.inquiry.created", booking.id)
    db.session.commit()
    return response(booking.public(), "Inquiry sent. The guide must confirm date and availability.", 201)
