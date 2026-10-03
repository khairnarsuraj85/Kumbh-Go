from flask import Blueprint
from flask_jwt_extended import get_jwt_identity

from .. import error_response, response
from ..extensions import db
from ..models import Booking, Business, User
from ..utils.api import auth_required, current_user, list_response
from ..schemas.common import model_payload
from .management import business_service_ids

business_bp = Blueprint("business", __name__, url_prefix="/api/v1/businesses")


@business_bp.post("")
@auth_required({"business_owner", "admin", "super_admin"})
def register_business():
    data = model_payload(
        Business,
        {
            "business_name",
            "owner_name",
            "phone",
            "email",
            "category",
            "address",
            "latitude",
            "longitude",
            "opening_hours",
            "pricing",
            "description",
            "photos",
            "documents",
        },
        {
            "business_name",
            "owner_name",
            "phone",
            "category",
            "address",
            "latitude",
            "longitude",
        },
    )
    required = [
        "business_name",
        "owner_name",
        "phone",
        "category",
        "address",
        "latitude",
        "longitude",
    ]
    missing = [field for field in required if data.get(field) is None]
    if missing:
        return error_response(
            "VALIDATION_ERROR",
            "Invalid request",
            400,
            {field: "This field is required" for field in missing},
        )
    if data["category"] not in {
        "restaurant",
        "hotel",
        "parking",
        "transport",
        "local_service",
    }:
        return error_response(
            "VALIDATION_ERROR",
            "Invalid category",
            400,
            {"category": "Unsupported category"},
        )
    business = Business(
        owner_id=get_jwt_identity(),
        business_name=data["business_name"],
        owner_name=data["owner_name"],
        phone=data["phone"],
        email=data.get("email"),
        category=data["category"],
        address=data["address"],
        latitude=data["latitude"],
        longitude=data["longitude"],
        opening_hours=data.get("opening_hours", {}),
        pricing=data.get("pricing", {}),
        description=data.get("description"),
        photos=data.get("photos", []),
        documents=data.get("documents", []),
    )
    db.session.add(business)
    db.session.commit()
    return response(business.public(), "Business submitted for approval", 201)


@business_bp.get("/mine")
@auth_required({"business_owner", "admin", "super_admin"})
def my_businesses():
    query = Business.query.order_by(Business.created_at.desc())
    if current_user(User).role not in {"admin", "super_admin"}:
        query = query.filter_by(owner_id=get_jwt_identity())
    return list_response(query, "Business portfolio fetched successfully")


@business_bp.get("/dashboard")
@auth_required({"business_owner", "admin", "super_admin"})
def owner_dashboard():
    query = Business.query
    if current_user(User).role not in {"admin", "super_admin"}:
        query = query.filter_by(owner_id=get_jwt_identity())
    businesses = query.all()
    business_ids = [
        sid for business in businesses for sid in business_service_ids(business.id)
    ]
    bookings = (
        Booking.query.filter(Booking.service_id.in_(business_ids)).count()
        if business_ids
        else 0
    )
    return response(
        {
            "businesses": len(businesses),
            "pending_approvals": sum(
                business.status == "pending" for business in businesses
            ),
            "approved_businesses": sum(
                business.status == "approved" for business in businesses
            ),
            "bookings": bookings,
        },
        "Business dashboard fetched successfully",
    )


@business_bp.get("/<business_id>")
@auth_required()
def get_business(business_id):
    business = db.session.get(Business, business_id)
    if not business:
        return error_response("NOT_FOUND", "Business not found", 404)
    if business.owner_id != get_jwt_identity() and current_user(User).role not in {
        "admin",
        "super_admin",
    }:
        return error_response(
            "FORBIDDEN", "You do not have permission to view this business", 403
        )
    return response(business.public())


@business_bp.patch("/<business_id>")
@auth_required()
def update_business(business_id):
    business = db.session.get(Business, business_id)
    if not business:
        return error_response("NOT_FOUND", "Business not found", 404)
    if business.owner_id != get_jwt_identity() and current_user(User).role not in {
        "admin",
        "super_admin",
    }:
        return error_response(
            "FORBIDDEN", "You do not have permission to modify this business", 403
        )
    for field, value in model_payload(
        Business,
        {
            "business_name",
            "owner_name",
            "phone",
            "email",
            "address",
            "latitude",
            "longitude",
            "opening_hours",
            "pricing",
            "description",
            "photos",
            "documents",
        },
    ).items():
        if field in {
            "business_name",
            "owner_name",
            "phone",
            "email",
            "address",
            "latitude",
            "longitude",
            "opening_hours",
            "pricing",
            "description",
            "photos",
            "documents",
        }:
            setattr(business, field, value)
    db.session.commit()
    return response(business.public(), "Business updated successfully")
