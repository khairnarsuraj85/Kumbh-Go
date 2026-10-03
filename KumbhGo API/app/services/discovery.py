import math
from datetime import datetime
from zoneinfo import ZoneInfo
from flask import request
from sqlalchemy import or_
from ..schemas.common import fail
from ..services.providers import distance_km
from ..utils.api import pagination_params
from .. import response
from ..models import Business

SPECIAL_SCAN_LIMIT = 5000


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
    ranges = hours.get(str(now.weekday()), []) if isinstance(hours, dict) else []
    if not isinstance(ranges, (list, tuple)):
        return False
    time = now.strftime("%H:%M")
    return any(
        isinstance(pair, (list, tuple))
        and len(pair) == 2
        and all(isinstance(value, str) for value in pair)
        and pair[0] <= time < pair[1]
        for pair in ranges
    )


def filtered_page(query, model, serializer=None, distance_precision=2):
    query = published(query, model)
    if hasattr(model, "is_active"):
        query = query.filter(model.is_active.is_(True))
    if hasattr(model, "expires_at"):
        from ..models.entities import utc_now

        query = query.filter(
            (model.expires_at.is_(None)) | (model.expires_at > utc_now())
        )
    if request.args.get("q"):
        name = getattr(model, "route_name", None)
        if name is None:
            name = getattr(model, "name", None)
        if name is None:
            fail("q", "Search is not supported for this resource")
        query = query.filter(name.icontains(request.args["q"], autoescape=True))
    if request.args.get("category") and hasattr(model, "category"):
        query = query.filter(model.category == request.args["category"])
    price = getattr(model, "price_range", None)
    if price is None:
        price = getattr(model, "price", None)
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
        if hasattr(model, "latitude") and hasattr(model, "longitude"):
            query = query.filter(
                model.latitude.between(lat - radius / 110, lat + radius / 110)
            )
            longitude_delta = min(
                180,
                radius
                / (110 * max(abs(math.cos(math.radians(lat))), 1e-8)),
            )
            if longitude_delta < 180:
                lower, upper = lon - longitude_delta, lon + longitude_delta
                if lower < -180:
                    query = query.filter(
                        or_(model.longitude >= lower + 360, model.longitude <= upper)
                    )
                elif upper > 180:
                    query = query.filter(
                        or_(model.longitude >= lower, model.longitude <= upper - 360)
                    )
                else:
                    query = query.filter(model.longitude.between(lower, upper))
            location = (lat, lon, radius)
    sort = request.args.get("sort", "distance" if location else "name")
    if sort not in {"name", "distance", "price"}:
        fail("sort", "Use name, distance or price")
    page, limit = pagination_params()
    if page is None:
        fail("page", "Invalid pagination")

    # Name and price ordering can be paginated in SQL. Python-only filters and
    # geodesic distance ranking are bounded so malformed/broad requests cannot
    # materialize an unlimited catalog in one API call.
    special_filter = location is not None or request.args.get("open_now") == "true"
    if not special_filter:
        if sort == "price" and price is not None:
            ordering = (price.is_(None), price.asc(), model.id.asc())
        elif sort == "name":
            name = getattr(model, "route_name", None)
            if name is None:
                name = getattr(model, "name", None)
            ordering = (
                (name.asc(), model.id.asc())
                if name is not None
                else (model.id.asc(),)
            )
        else:
            ordering = (model.id.asc(),)
        total = query.order_by(None).count()
        items = (
            query.order_by(*ordering)
            .offset((page - 1) * limit)
            .limit(limit)
            .all()
        )
        rows = [(serializer(item) if serializer else item.public()) for item in items]
        return rows, _pagination(page, limit, total)

    candidates = query.order_by(None).count()
    if candidates > SPECIAL_SCAN_LIMIT:
        fail(
            "filters",
            f"Narrow the search to at most {SPECIAL_SCAN_LIMIT} candidate resources",
        )
    rows = []
    for row in query.order_by(model.id).yield_per(250):
        if request.args.get("open_now") == "true" and not open_now(
            getattr(row, "opening_hours", {})
        ):
            continue
        data = serializer(row) if serializer else row.public()
        distance = None
        if location:
            distance = distance_km(
                location[0], location[1], row.latitude, row.longitude
            )
            if distance > location[2]:
                continue
            data["distance_km"] = round(distance, distance_precision)
        rows.append((row, data, distance))

    def sort_key(entry):
        row, data, distance = entry
        if sort == "distance":
            return distance if distance is not None else math.inf
        if sort == "price":
            value = getattr(row, "price_range", None)
            if value is None:
                value = getattr(row, "price", None)
            return value if value is not None else math.inf
        value = getattr(row, "name", None)
        if value is None:
            value = getattr(row, "route_name", None)
        return value if value is not None else str(row.id)

    rows.sort(key=sort_key)
    start = (page - 1) * limit
    selected = [data for _, data, _ in rows[start : start + limit]]
    return selected, _pagination(page, limit, len(rows))


def _pagination(page, limit, total):
    return {
        "page": page,
        "limit": limit,
        "total": total,
        "total_pages": math.ceil(total / limit),
    }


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


def discover(query, model, serializer=None, distance_precision=2):
    rows, pagination = filtered_page(
        query,
        model,
        serializer=serializer,
        distance_precision=distance_precision,
    )
    return response(rows, pagination=pagination)
