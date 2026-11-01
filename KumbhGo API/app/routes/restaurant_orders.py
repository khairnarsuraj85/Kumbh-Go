import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from flask import Blueprint, current_app
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import Conflict, NotFound, ServiceUnavailable

from .. import response
from ..extensions import db
from ..models import (
    Business,
    MenuCategory,
    MenuItem,
    Restaurant,
    RestaurantOrder,
    RestaurantOrderItem,
    User,
)
from ..schemas.common import fail, payload
from ..services.discovery import owner_published
from ..services.notifications import notify
from ..utils.api import auth_required, list_response
from .management import owned_business

restaurant_orders_bp = Blueprint("restaurant_orders", __name__, url_prefix="/api/v1")
MAX_ORDER_ITEMS = 20
MAX_ITEM_QUANTITY = 20
MAX_ORDER_TOTAL_RUPEES = 2_147_483_647
# Razorpay's published India terms cap a transaction at INR 25 lakh. A
# merchant's own account risk limits may be lower.
MAX_RAZORPAY_ORDER_TOTAL_RUPEES = 2_500_000
IDEMPOTENCY_KEY = re.compile(r"[A-Za-z0-9._:-]{8,100}\Z")
STATUS_TRANSITIONS = {
    "pending": {"accepted", "rejected", "cancelled"},
    "accepted": {"preparing", "cancelled"},
    "preparing": {"ready", "cancelled"},
    "ready": {"completed"},
}


def order_request_hash(restaurant_id, lines, payment_method="pay_at_restaurant"):
    normalized = {
        "restaurant_id": restaurant_id,
        "items": [
            {"menu_item_id": item_id, "quantity": quantity}
            for item_id, quantity in lines
        ],
    }
    if payment_method != "pay_at_restaurant":
        normalized["payment_method"] = payment_method
    encoded = json.dumps(normalized, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def requested_order_lines(data):
    if set(data) not in (
        {"items", "idempotency_key"},
        {"items", "idempotency_key", "payment_method"},
    ):
        fail("_schema", "Only items, idempotency_key and payment_method are accepted")
    payment_method = data.get("payment_method", "pay_at_restaurant")
    if not isinstance(payment_method, str) or payment_method not in {"pay_at_restaurant", "razorpay"}:
        fail("payment_method", "Choose pay_at_restaurant or razorpay")
    key = data.get("idempotency_key")
    if not isinstance(key, str) or not IDEMPOTENCY_KEY.fullmatch(key):
        fail("idempotency_key", "Use 8 to 100 letters, numbers, dots, underscores, colons or hyphens")
    entries = data.get("items")
    if not isinstance(entries, list) or not 1 <= len(entries) <= MAX_ORDER_ITEMS:
        fail("items", f"Choose between 1 and {MAX_ORDER_ITEMS} menu items")
    lines = []
    seen = set()
    for position, entry in enumerate(entries):
        if not isinstance(entry, dict) or set(entry) != {"menu_item_id", "quantity"}:
            fail("items", "Each line requires only menu_item_id and quantity")
        item_id = entry.get("menu_item_id")
        quantity = entry.get("quantity")
        if not isinstance(item_id, str) or not item_id.strip() or len(item_id) > 36:
            fail(f"items.{position}.menu_item_id", "Choose a valid menu item")
        if isinstance(quantity, bool) or not isinstance(quantity, int) or not 1 <= quantity <= MAX_ITEM_QUANTITY:
            fail(f"items.{position}.quantity", f"Choose a quantity from 1 to {MAX_ITEM_QUANTITY}")
        if item_id in seen:
            fail("items", "Use one line per menu item")
        seen.add(item_id)
        lines.append((item_id, quantity))
    return key, lines, payment_method


@restaurant_orders_bp.post("/restaurants/<restaurant_id>/orders")
@auth_required({"user"})
def create_restaurant_order(restaurant_id):
    data = payload()
    idempotency_key, lines, payment_method = requested_order_lines(data)
    customer_id = get_jwt_identity()
    request_hash = order_request_hash(restaurant_id, lines, payment_method)

    previous = RestaurantOrder.query.filter_by(
        customer_id=customer_id, idempotency_key=idempotency_key
    ).first()
    if previous:
        if previous.request_hash != request_hash:
            raise Conflict("This order request key was already used for different items")
        return response(previous.public(), "Order already received", 200)

    restaurant = db.session.execute(
        db.select(Restaurant)
        .where(Restaurant.id == restaurant_id)
        .with_for_update()
    ).scalar_one_or_none()
    if (
        not restaurant
        or not restaurant.business_id
        or not restaurant.is_active
        or not owner_published(restaurant)
    ):
        raise NotFound("Restaurant is not accepting pickup orders")
    if not restaurant.is_open:
        raise Conflict("Restaurant is closed and is not accepting pickup orders")

    item_ids = [item_id for item_id, _ in lines]
    active_categories = db.select(MenuCategory.id).where(
        MenuCategory.restaurant_id == restaurant.id,
        MenuCategory.is_active.is_(True),
    )
    menu_items = db.session.execute(
        db.select(MenuItem)
        .where(
            MenuItem.restaurant_id == restaurant.id,
            MenuItem.id.in_(item_ids),
            MenuItem.is_available.is_(True),
            or_(MenuItem.category_id.is_(None), MenuItem.category_id.in_(active_categories)),
        )
        .order_by(MenuItem.id)
        .with_for_update()
    ).scalars().all()
    items_by_id = {item.id: item for item in menu_items}
    if len(items_by_id) != len(lines):
        raise Conflict("One or more menu items are unavailable. Refresh the menu and try again.")

    order_items = []
    total = 0
    for position, (item_id, quantity) in enumerate(lines):
        menu_item = items_by_id[item_id]
        unit_price = menu_item.price
        if isinstance(unit_price, bool) or not isinstance(unit_price, int) or unit_price < 0:
            raise Conflict("A menu price is invalid. Contact the restaurant.")
        line_total = unit_price * quantity
        total += line_total
        if total > MAX_ORDER_TOTAL_RUPEES:
            fail("items", "The order total is too large")
        order_items.append(
            RestaurantOrderItem(
                menu_item_id=menu_item.id,
                name_snapshot=menu_item.name,
                quantity=quantity,
                unit_price_rupees=unit_price,
                line_total_rupees=line_total,
                position=position,
            )
        )

    if payment_method == "razorpay" and total < 1:
        raise Conflict("Online pickup orders must total at least INR 1")
    if payment_method == "razorpay":
        if total > MAX_RAZORPAY_ORDER_TOTAL_RUPEES:
            fail("items", "Online pickup orders cannot exceed INR 25,00,000")
        if not all(
            current_app.config.get(key)
            for key in ("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET")
        ):
            raise ServiceUnavailable("Online restaurant checkout is not configured")
        business = db.session.get(Business, restaurant.business_id)
        from ..models.partners import PartnerProfile
        route_partner = PartnerProfile.query.filter_by(user_id=business.owner_id).first() if business else None
        if not route_partner or not route_partner.razorpay_account_id:
            raise ServiceUnavailable("This restaurant is not enabled for online checkout")

    order = RestaurantOrder(
        restaurant_id=restaurant.id,
        customer_id=customer_id,
        status="pending",
        fulfillment_type="pickup",
        payment_method=payment_method,
        payment_status="unpaid",
        currency="INR",
        total_rupees=total,
        idempotency_key=idempotency_key,
        request_hash=request_hash,
        items=order_items,
    )
    db.session.add(order)
    business = db.session.get(Business, restaurant.business_id)
    if business:
        notify(
            business.owner_id,
            "New pickup order",
            "A customer submitted a restaurant order for confirmation.",
            "/orders",
            "restaurant_order",
        )
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        previous = RestaurantOrder.query.filter_by(
            customer_id=customer_id, idempotency_key=idempotency_key
        ).first()
        if previous and previous.request_hash == request_hash:
            return response(previous.public(), "Order already received", 200)
        if previous:
            raise Conflict("This order request key was already used for different items")
        raise
    return response(order.public(), "Pickup order submitted for restaurant confirmation", 201)


@restaurant_orders_bp.get("/orders")
@auth_required({"user"})
def customer_restaurant_orders():
    query = RestaurantOrder.query.filter_by(customer_id=get_jwt_identity()).order_by(
        RestaurantOrder.created_at.desc()
    )
    return list_response(query)


@restaurant_orders_bp.get("/orders/<order_id>")
@auth_required({"user"})
def customer_restaurant_order(order_id):
    order = RestaurantOrder.query.filter_by(
        id=order_id, customer_id=get_jwt_identity()
    ).first()
    if not order:
        raise NotFound("Order not found")
    return response(order.public())


@restaurant_orders_bp.post("/orders/<order_id>/cancel")
@auth_required({"user"})
def cancel_customer_restaurant_order(order_id):
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(
            RestaurantOrder.id == order_id,
            RestaurantOrder.customer_id == get_jwt_identity(),
        )
        .with_for_update()
    ).scalar_one_or_none()
    if not order:
        raise NotFound("Order not found")
    if order.status != "pending" and not (
        order.status == "accepted" and order.payment_method == "razorpay"
    ):
        raise Conflict("This order can no longer be cancelled")
    order.status = "cancelled"
    if order.payment_status == "paid":
        from ..services.payment_gateway import refund_restaurant_order

        refund = refund_restaurant_order(order)
        order.payment_status = refund.status
    restaurant = db.session.get(Restaurant, order.restaurant_id)
    business = db.session.get(Business, restaurant.business_id) if restaurant else None
    if business:
        notify(
            business.owner_id,
            "Pickup order cancelled",
            "A customer cancelled a pickup order. Any online payment that completes will be refunded.",
            "/orders",
            "restaurant_order",
        )
    db.session.commit()
    return response(order.public(), "Order cancelled")


@restaurant_orders_bp.get("/businesses/<business_id>/orders")
@auth_required({"business_owner", "admin", "super_admin"})
def partner_restaurant_orders(business_id):
    business = owned_business(business_id)
    if business.category != "restaurant":
        raise NotFound("Restaurant not found")
    restaurant = Restaurant.query.filter_by(business_id=business.id).first()
    if not restaurant:
        raise NotFound("Restaurant not found")
    return list_response(
        RestaurantOrder.query.filter_by(restaurant_id=restaurant.id).order_by(
            RestaurantOrder.created_at.desc()
        )
    )


@restaurant_orders_bp.get("/businesses/<business_id>/orders/summary")
@auth_required({"business_owner", "admin", "super_admin"})
def partner_restaurant_order_summary(business_id):
    business = owned_business(business_id)
    if business.category != "restaurant":
        raise NotFound("Restaurant not found")
    restaurant = Restaurant.query.filter_by(business_id=business.id).first()
    if not restaurant:
        raise NotFound("Restaurant not found")
    local_start = datetime.now(ZoneInfo("Asia/Kolkata")).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    utc_start = local_start.astimezone(timezone.utc)
    utc_end = (local_start + timedelta(days=1)).astimezone(timezone.utc)
    query = RestaurantOrder.query.filter_by(restaurant_id=restaurant.id)
    today_count = query.filter(
        RestaurantOrder.created_at >= utc_start,
        RestaurantOrder.created_at < utc_end,
    ).count()
    pending_count = query.filter_by(status="pending").count()
    return response({"today_orders": today_count, "pending_orders": pending_count})


@restaurant_orders_bp.patch("/businesses/<business_id>/orders/<order_id>/status")
@auth_required({"business_owner", "admin", "super_admin"})
def update_partner_restaurant_order_status(business_id, order_id):
    business = owned_business(business_id)
    if business.category != "restaurant":
        raise NotFound("Restaurant not found")
    restaurant = Restaurant.query.filter_by(business_id=business.id).first()
    if not restaurant:
        raise NotFound("Restaurant not found")
    data = payload()
    if set(data) != {"status"}:
        fail("_schema", "Only status may be changed")
    next_status = data.get("status")
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(
            RestaurantOrder.id == order_id,
            RestaurantOrder.restaurant_id == restaurant.id,
        )
        .with_for_update()
    ).scalar_one_or_none()
    if not order:
        raise NotFound("Order not found")
    if not isinstance(next_status, str) or next_status not in STATUS_TRANSITIONS.get(order.status, set()):
        raise Conflict("Invalid restaurant order transition")
    if (
        next_status == "preparing"
        and order.payment_method == "razorpay"
        and order.payment_status != "paid"
    ):
        raise Conflict("The customer must complete online payment before preparation starts")
    order.status = next_status
    if next_status == "cancelled" and order.payment_status == "paid":
        from ..services.payment_gateway import refund_restaurant_order

        refund = refund_restaurant_order(order)
        order.payment_status = refund.status
    customer = db.session.get(User, order.customer_id)
    status_message = {
        "accepted": "The restaurant accepted your pickup order.",
        "preparing": "The restaurant is preparing your order.",
        "ready": "Your pickup order is ready at the restaurant.",
        "completed": "The restaurant marked your order complete.",
        "cancelled": "The restaurant cancelled your pickup order. Any online payment that completes will be refunded.",
        "rejected": "The restaurant could not accept your order.",
    }[next_status]
    if customer:
        notify(
            customer.id,
            "Restaurant order update",
            status_message,
            "/orders",
            "restaurant_order",
        )
    db.session.commit()
    return response(order.public(), "Order status updated")
