import math
from datetime import datetime
from zoneinfo import ZoneInfo
from flask import request
from ..schemas.common import fail
from ..services.providers import distance_km
from ..utils.api import pagination_params
from .. import response
from ..models import Business


def published(query, model):
    if hasattr(model, "business_id"):
        query = query.filter(
            model.business_id.is_(None)
            | model.business_id.in_(db_approved_business_ids())
        )
    return query


def db_approved_business_ids():
    from ..models.partners import PartnerProfile, PartnerSubscription
    from ..models.entities import utc_now
    return (
        Business.query.with_entities(Business.id)
        .outerjoin(PartnerProfile, PartnerProfile.user_id == Business.owner_id)
        .outerjoin(PartnerSubscription, PartnerSubscription.partner_id == PartnerProfile.id)
        .filter(Business.status == "approved")
        .filter(
            PartnerProfile.id.is_(None)
            | ((PartnerProfile.verification_status == "APPROVED")
               & PartnerSubscription.status.in_(["TRIAL", "ACTIVE"])
               & (PartnerSubscription.valid_until > utc_now()))
        )
    )


def owner_published(item):
    if not getattr(item, "business_id", None):
        return True
    return (
        db_approved_business_ids().filter(Business.id == item.business_id).first()
        is not None
    )


def open_now(hours):
    now = datetime.now(ZoneInfo("Asia/Kolkata"))
    ranges = (hours or {}).get(str(now.weekday()), [])
    time = now.strftime("%H:%M")
    return any(
        isinstance(pair, list) and len(pair) == 2 and pair[0] <= time < pair[1]
        for pair in ranges
    )


def filtered(query, model):
    query = published(query, model)
    if hasattr(model, "is_active"):
        query = query.filter(model.is_active.is_(True))
    if hasattr(model, "expires_at"):
        from ..models.entities import utc_now

        query = query.filter(
            (model.expires_at.is_(None)) | (model.expires_at > utc_now())
        )
    if request.args.get("q"):
        name = model.route_name if hasattr(model, "route_name") else model.name
        query = query.filter(name.icontains(request.args["q"], autoescape=True))
    if request.args.get("category") and hasattr(model, "category"):
        query = query.filter(model.category == request.args["category"])
    price = getattr(model, "price_range", getattr(model, "price", None))
    for key in ("min_price", "max_price"):
        if key in request.args:
            try:
                value = int(request.args[key])
                if value < 0:
                    raise ValueError
            except ValueError:
                fail(key, "Use a non-negative integer")
            if price is not None:
                query = query.filter(
                    price >= value if key == "min_price" else price <= value
                )
    if request.args.get("pure_veg") == "true" and hasattr(model, "pure_veg"):
        query = query.filter(model.pure_veg.is_(True))
    if request.args.get("veg") == "true" and hasattr(model, "food_type"):
        query = query.filter(model.food_type.in_(["vegetarian", "vegan"]))
    location = None
    if any(k in request.args for k in ("latitude", "longitude", "radius")):
        try:
            lat, lon, radius = (
                float(request.args[k]) for k in ("latitude", "longitude", "radius")
            )
            if (
                not all(math.isfinite(v) for v in (lat, lon, radius))
                or abs(lat) > 90
                or abs(lon) > 180
                or not 0 < radius <= 100
            ):
                raise ValueError
        except (ValueError, KeyError):
            fail("location", "Supply latitude, longitude and radius (0–100 km)")
        if hasattr(model, "latitude"):
            query = query.filter(
                model.latitude.between(lat - radius / 110, lat + radius / 110)
            )
            location = (lat, lon, radius)
    rows = []
    for row in query.order_by(model.id).all():
        if request.args.get("open_now") == "true" and not open_now(
            getattr(row, "opening_hours", {})
        ):
            continue
        data = row.public()
        if location:
            distance = distance_km(
                location[0], location[1], row.latitude, row.longitude
            )
            if distance > location[2]:
                continue
            data["distance_km"] = round(distance, 2)
        rows.append(data)
    sort = request.args.get("sort", "distance" if location else "name")
    if sort not in {"name", "distance", "price"}:
        fail("sort", "Use name, distance or price")
    rows.sort(
        key=lambda x: x.get("distance_km", math.inf)
        if sort == "distance"
        else (x.get("price_range") or x.get("price") or math.inf)
        if sort == "price"
        else x.get("name", x.get("route_name", ""))
    )
    return rows


def page_data(rows):
    page, limit = pagination_params()
    if page is None:
        fail("page", "Invalid pagination")
    return rows[(page - 1) * limit : page * limit], {
        "page": page,
        "limit": limit,
        "total": len(rows),
        "total_pages": math.ceil(len(rows) / limit),
    }


def discover(query, model):
    rows, pagination = page_data(filtered(query, model))
    return response(rows, pagination=pagination)
