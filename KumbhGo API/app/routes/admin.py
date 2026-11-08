from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import or_
from .. import error_response, response
from ..extensions import db
from ..models import (
    Booking,
    Business,
    EmergencyContact,
    Hotel,
    KumbhUpdate,
    Parking,
    Restaurant,
    User,
    RestaurantOrder,
    PaymentTransaction,
)
from ..models.security import AuditEvent
from ..models.entities import utc_now
from ..utils.api import auth_required, list_response, pagination_params
from ..schemas.common import model_payload
from .management import audit

admin_bp = Blueprint("admin", __name__, url_prefix="/api/v1/admin")
ADMIN_ROLES = {"admin", "super_admin"}


def serialized_page(query, serializer):
    page, limit = pagination_params()
    if page is None:
        return error_response("VALIDATION_ERROR", "Invalid pagination", 400)
    result = query.paginate(page=page, per_page=limit, error_out=False)
    return response(
        [serializer(item) for item in result.items],
        pagination={
            "page": page,
            "limit": limit,
            "total": result.total,
            "total_pages": result.pages,
        },
    )


@admin_bp.get("/health")
@auth_required(ADMIN_ROLES)
def health():
    db.session.execute(db.select(1)).scalar_one()
    return response({"status": "healthy", "checked_at": utc_now().isoformat()})


@admin_bp.get("/dashboard")
@auth_required(ADMIN_ROLES)
def dashboard():
    return response(
        {
            "users": User.query.count(),
            "businesses": Business.query.count(),
            "restaurants": Restaurant.query.count(),
            "hotels": Hotel.query.count(),
            "parking": Parking.query.count(),
            "drivers": User.query.filter_by(role="driver").count(),
            "bookings": Booking.query.count(),
            "pending_approvals": Business.query.filter_by(status="pending").count(),
        }
    )


@admin_bp.get("/users")
@auth_required(ADMIN_ROLES)
def users():
    query = User.query
    search = request.args.get("q", "").strip()
    if search:
        query = query.filter(
            or_(
                User.name.ilike(f"%{search}%"),
                User.phone.ilike(f"%{search}%"),
                User.email.ilike(f"%{search}%"),
            )
        )
    if request.args.get("role"):
        query = query.filter(User.role == request.args["role"])
    if request.args.get("active") in {"true", "false"}:
        query = query.filter(User.is_active.is_(request.args["active"] == "true"))

    def admin_user(item):
        data = item.public()
        data["is_active"] = item.is_active
        return data

    return serialized_page(query.order_by(User.created_at.desc()), admin_user)


@admin_bp.patch("/users/<user_id>/status")
@auth_required(ADMIN_ROLES)
def user_status(user_id):
    actor = db.session.get(User, get_jwt_identity())
    item = db.session.get(User, user_id)
    if not item:
        return error_response("NOT_FOUND", "User not found", 404)
    data = request.get_json(silent=True) or {}
    if set(data) != {"is_active"} or not isinstance(data["is_active"], bool):
        return error_response("VALIDATION_ERROR", "is_active must be boolean", 400)
    if item.id == actor.id and not data["is_active"]:
        return error_response("CONFLICT", "You cannot suspend your own account", 409)
    if item.role in ADMIN_ROLES and actor.role != "super_admin":
        return error_response("FORBIDDEN", "Only a super administrator can manage administrators", 403)
    item.is_active = data["is_active"]
    audit("user.activated" if item.is_active else "user.suspended", item.id)
    db.session.commit()
    result = item.public()
    result["is_active"] = item.is_active
    return response(result, "User status updated")


@admin_bp.get("/kumbh/updates")
@auth_required(ADMIN_ROLES)
def all_updates():
    return list_response(KumbhUpdate.query.order_by(KumbhUpdate.created_at.desc()))


@admin_bp.get("/emergency")
@auth_required(ADMIN_ROLES)
def all_emergency_contacts():
    return list_response(EmergencyContact.query.order_by(EmergencyContact.created_at.desc()))


@admin_bp.get("/bookings")
@auth_required(ADMIN_ROLES)
def all_bookings():
    query = Booking.query
    if request.args.get("status"):
        query = query.filter(Booking.status == request.args["status"])
    return list_response(query.order_by(Booking.created_at.desc()))


@admin_bp.get("/restaurant-orders")
@auth_required(ADMIN_ROLES)
def all_restaurant_orders():
    query = RestaurantOrder.query
    if request.args.get("status"):
        query = query.filter(RestaurantOrder.status == request.args["status"])
    return list_response(query.order_by(RestaurantOrder.created_at.desc()))


@admin_bp.get("/payments")
@auth_required(ADMIN_ROLES)
def all_payments():
    query = PaymentTransaction.query
    if request.args.get("status"):
        query = query.filter(PaymentTransaction.status == request.args["status"])
    return list_response(query.order_by(PaymentTransaction.created_at.desc()))


@admin_bp.get("/audit-events")
@auth_required(ADMIN_ROLES)
def audit_events():
    def serialize(item):
        actor = db.session.get(User, item.actor_id)
        return {
            "id": item.id,
            "actor_id": item.actor_id,
            "actor_name": actor.name if actor else "Unknown administrator",
            "action": item.action,
            "resource_id": item.resource_id,
            "request_id": item.request_id,
            "created_at": item.created_at.isoformat(),
        }

    return serialized_page(AuditEvent.query.order_by(AuditEvent.created_at.desc()), serialize)


@admin_bp.get("/businesses")
@auth_required(ADMIN_ROLES)
def businesses():
    return list_response(Business.query.order_by(Business.created_at.desc()))


def sync_business_status(business, status):
    business.status = status
    for model in (Restaurant, Hotel):
        model.query.filter_by(business_id=business.id).update(
            {"is_active": status == "approved"}
        )


def set_business_status(business_id, status):
    business = db.session.get(Business, business_id)
    if not business:
        return error_response("NOT_FOUND", "Business not found", 404)
    from ..models.partners import PartnerProfile
    if PartnerProfile.query.filter_by(user_id=business.owner_id).first():
        return error_response("CONFLICT", "Use the partner verification workflow for this account", 409)
    # Legacy businesses remain reviewable during migration. All new partner
    # applications are reviewed through /admin/partners/{id}/verification.
    sync_business_status(business, status)
    audit("business." + status, business_id)
    db.session.commit()
    return response(business.public(), f"Business {status}")


@admin_bp.post("/businesses/<business_id>/approve")
@auth_required(ADMIN_ROLES)
def approve(business_id):
    return set_business_status(business_id, "approved")


@admin_bp.post("/businesses/<business_id>/reject")
@auth_required(ADMIN_ROLES)
def reject(business_id):
    return set_business_status(business_id, "rejected")


@admin_bp.post("/businesses/<business_id>/suspend")
@auth_required(ADMIN_ROLES)
def suspend(business_id):
    return set_business_status(business_id, "suspended")


@admin_bp.post("/kumbh/updates")
@auth_required(ADMIN_ROLES)
def create_update():
    data = model_payload(
        KumbhUpdate,
        {
            "title",
            "description",
            "category",
            "source",
            "priority",
            "deep_link",
            "expires_at",
        },
        {"title", "description", "category", "source"},
    )
    required = ["title", "description", "category", "source"]
    missing = [field for field in required if not data.get(field)]
    if missing:
        return error_response(
            "VALIDATION_ERROR",
            "Invalid request",
            400,
            {field: "This field is required" for field in missing},
        )
    update = KumbhUpdate(
        title=data["title"],
        description=data["description"],
        category=data["category"],
        source=data["source"],
        priority=data.get("priority", "normal"),
        deep_link=data.get("deep_link"),
        expires_at=data.get("expires_at"),
    )
    db.session.add(update)
    db.session.flush()
    audit("update.create", update.id)
    db.session.commit()
    return response(update.public(), "Kumbh update created", 201)


@admin_bp.patch("/kumbh/updates/<update_id>")
@auth_required(ADMIN_ROLES)
def patch_update(update_id):
    update = db.session.get(KumbhUpdate, update_id)
    if not update:
        return error_response("NOT_FOUND", "Update not found", 404)
    data = model_payload(
        KumbhUpdate,
        {
            "title",
            "description",
            "category",
            "priority",
            "source",
            "deep_link",
            "is_active",
            "expires_at",
        },
    )
    for field, value in data.items():
        setattr(update, field, value)
    audit("update.edit", update_id)
    db.session.commit()
    return response(update.public(), "Kumbh update updated")


@admin_bp.delete("/kumbh/updates/<update_id>")
@auth_required(ADMIN_ROLES)
def delete_update(update_id):
    update = db.session.get(KumbhUpdate, update_id)
    if not update:
        return error_response("NOT_FOUND", "Update not found", 404)
    audit("update.delete", update_id)
    db.session.delete(update)
    db.session.commit()
    return response(None, "Kumbh update deleted")


@admin_bp.post("/emergency")
@auth_required(ADMIN_ROLES)
def create_emergency():
    data = model_payload(
        EmergencyContact,
        {"name", "category", "phone", "address", "description"},
        {"name", "category", "phone"},
    )
    required = ["name", "category", "phone"]
    if any(not data.get(field) for field in required):
        return error_response(
            "VALIDATION_ERROR", "name, category, and phone are required", 400
        )
    item = EmergencyContact(
        name=data["name"],
        category=data["category"],
        phone=data["phone"],
        address=data.get("address"),
        description=data.get("description"),
    )
    db.session.add(item)
    db.session.flush()
    audit("emergency.create", item.id)
    db.session.commit()
    return response(item.public(), "Emergency contact created", 201)


@admin_bp.patch("/emergency/<item_id>")
@auth_required(ADMIN_ROLES)
def patch_emergency(item_id):
    item = db.session.get(EmergencyContact, item_id)
    if not item:
        return error_response("NOT_FOUND", "Emergency contact not found", 404)
    for field, value in model_payload(
        EmergencyContact,
        {"name", "category", "phone", "address", "description", "is_active"},
    ).items():
        setattr(item, field, value)
    audit("emergency.edit", item_id)
    db.session.commit()
    return response(item.public(), "Emergency contact updated")


@admin_bp.delete("/emergency/<item_id>")
@auth_required(ADMIN_ROLES)
def delete_emergency(item_id):
    item = db.session.get(EmergencyContact, item_id)
    if not item:
        return error_response("NOT_FOUND", "Emergency contact not found", 404)
    audit("emergency.delete", item_id)
    db.session.delete(item)
    db.session.commit()
    return response(None, "Emergency contact deleted")
