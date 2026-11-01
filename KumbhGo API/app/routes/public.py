from datetime import timedelta
from zoneinfo import ZoneInfo
from flask import Blueprint, request
from .. import error_response, response
from ..extensions import db
from ..models import (
    BusRoute,
    BusStop,
    EmergencyContact,
    Hotel,
    KumbhUpdate,
    Parking,
    Place,
    Restaurant,
)
from ..models.catalog import MenuCategory, MenuItem, Review, Room
from ..models.entities import utc_now
from ..services.sessions import aware
from ..services.discovery import discover, filtered_page, page_data, owner_published
from ..services.inventory import room_remaining
from ..schemas.common import timestamp
from ..utils.api import list_response

public_bp = Blueprint("public", __name__, url_prefix="/api/v1")


def get_or_404(model, item_id):
    item = db.session.get(model, item_id)
    if (
        not item
        or not owner_published(item)
        or (hasattr(item, "is_active") and not item.is_active)
        or (getattr(item, "expires_at", None) and aware(item.expires_at) <= utc_now())
    ):
        return error_response("NOT_FOUND", "Resource not found", 404)
    return item


def add_collection(path, model):
    def listing():
        return discover(model.query, model)

    def detail(item_id):
        item = get_or_404(model, item_id)
        return item if isinstance(item, tuple) else response(item.public())

    public_bp.add_url_rule(path, model.__name__ + "_list", listing)
    public_bp.add_url_rule(path + "/<item_id>", model.__name__ + "_detail", detail)


for path, model in (
    ("/restaurants", Restaurant),
    ("/hotels", Hotel),
    ("/parking", Parking),
    ("/bus/stops", BusStop),
    ("/bus/routes", BusRoute),
    ("/kumbh/updates", KumbhUpdate),
    ("/emergency", EmergencyContact),
):
    add_collection(path, model)


@public_bp.get("/places/nearby")
def nearby_places():
    return discover(Place.query, Place)


@public_bp.get("/places/<item_id>")
def place(item_id):
    item = get_or_404(Place, item_id)
    return item if isinstance(item, tuple) else response(item.public())


@public_bp.get("/restaurants/<item_id>/menu")
def restaurant_menu(item_id):
    item = get_or_404(Restaurant, item_id)
    return (
        item
        if isinstance(item, tuple)
        else list_response(
            MenuItem.query.filter(
                MenuItem.restaurant_id == item_id,
                MenuItem.is_available.is_(True),
                MenuItem.category_id.is_(None)
                | MenuItem.category_id.in_(
                    db.session.query(MenuCategory.id).filter_by(
                        restaurant_id=item_id, is_active=True
                    )
                ),
            ).order_by(MenuItem.name)
        )
    )


@public_bp.get("/restaurants/<item_id>/reviews")
def restaurant_reviews(item_id):
    item = get_or_404(Restaurant, item_id)
    return (
        item
        if isinstance(item, tuple)
        else list_response(
            Review.query.filter_by(restaurant_id=item_id).order_by(
                Review.created_at.desc()
            )
        )
    )


@public_bp.get("/hotels/<item_id>/rooms")
def hotel_rooms(item_id):
    item = get_or_404(Hotel, item_id)
    return (
        item
        if isinstance(item, tuple)
        else list_response(
            Room.query.filter_by(hotel_id=item_id, is_active=True).order_by(Room.price)
        )
    )


@public_bp.get("/hotels/<item_id>/availability")
def hotel_availability(item_id):
    item = get_or_404(Hotel, item_id)
    if isinstance(item, tuple):
        return item
    start = timestamp(request.args.get("check_in"), "check_in")
    end = timestamp(request.args.get("check_out"), "check_out")
    india = ZoneInfo("Asia/Kolkata")
    nights = (end.astimezone(india).date() - start.astimezone(india).date()).days
    if (
        not 1 <= nights <= 30
        or end - start > timedelta(days=30)
    ):
        return error_response(
            "VALIDATION_ERROR", "Use a stay between 1 and 30 nights", 400
        )
    rows = []
    for room in Room.query.filter_by(hotel_id=item_id, is_active=True).all():
        rows.append(
            {
                **room.public(),
                "available": room_remaining(room, start, end),
            }
        )
    rows, pagination = page_data(rows)
    return response(rows, pagination=pagination)


@public_bp.get("/parking/<item_id>/availability")
def parking_availability(item_id):
    item = get_or_404(Parking, item_id)
    if isinstance(item, tuple):
        return item
    fresh = item.availability_at and aware(
        item.availability_at
    ) > utc_now() - timedelta(minutes=15)
    return response(
        {
            "status": item.status if fresh else "unknown",
            "available_car_spaces": item.available_car_spaces if fresh else None,
            "available_bike_spaces": item.available_bike_spaces if fresh else None,
            "available_by_vehicle": item.available_by_vehicle if fresh else None,
            "updated_at": item.availability_at.isoformat()
            if item.availability_at
            else None,
        }
    )


@public_bp.get("/bus/routes/<item_id>/status")
def bus_route_status(item_id):
    item = get_or_404(BusRoute, item_id)
    if isinstance(item, tuple):
        return item
    fresh = (
        item.status_source
        and item.status_at
        and aware(item.status_at) > utc_now() - timedelta(minutes=5)
    )
    return response(
        {
            "status": item.status if fresh or item.status == "scheduled" else "unknown",
            "source": item.status_source,
            "updated_at": item.status_at.isoformat() if item.status_at else None,
        }
    )


@public_bp.get("/search")
def search():
    if not request.args.get("q", "").strip():
        return error_response("VALIDATION_ERROR", "q is required", 400)
    groups, pages = {}, {}
    for key, model in (
        ("restaurants", Restaurant),
        ("hotels", Hotel),
        ("parking", Parking),
        ("places", Place),
        ("bus_routes", BusRoute),
    ):
        groups[key], pages[key] = filtered_page(model.query, model)
    return response(groups, pagination=pages)
