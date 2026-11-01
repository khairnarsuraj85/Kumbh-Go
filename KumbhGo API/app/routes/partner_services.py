from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import BadRequest, NotFound
from .. import response
from ..extensions import db
from ..models import Booking
from ..models.partners import PartnerProfile
from ..schemas.common import payload, fail
from ..services.partners import require_access, access
from ..utils.api import auth_required
from .partners import PARTNER_ROLES, public
from .management import audit

partner_services_bp = Blueprint("partner_services", __name__, url_prefix="/api/v1")
OPERATIONS = {
    "CAB": {"service_area", "available"},
    "BUS": {"route", "schedule", "available"},
    "OTHER": {"offerings", "opening_hours", "available"},
}


@partner_services_bp.put("/partners/me/operations")
@auth_required(PARTNER_ROLES)
def save_operations():
    profile = require_access(get_jwt_identity())
    allowed = OPERATIONS.get(profile.partner_type)
    if not allowed:
        raise BadRequest("Use the category inventory or driver endpoint")
    data = payload()
    if set(data) - allowed:
        fail("_schema", "Unsupported operational field")
    for key, value in data.items():
        if key == "available":
            if not isinstance(value, bool):
                fail(key, "Use a boolean")
        elif not isinstance(value, str) or len(value) > 1000:
            fail(key, "Use text up to 1000 characters")
    profile.operations = {**profile.operations, **data}
    audit("partner.operations.updated", profile.id)
    db.session.commit()
    return response(public(profile))


def service_public(profile):
    return {
        "id": profile.id,
        "name": profile.common.get("business_name"),
        "address": profile.common.get("address"),
        "latitude": profile.common.get("latitude"),
        "longitude": profile.common.get("longitude"),
        "partner_type": profile.partner_type,
        "description": " · ".join(
            str(v) for k, v in profile.operations.items() if k != "available"
        ),
        "available": profile.operations.get("available", False),
    }


@partner_services_bp.get("/partner-services")
def services():
    from ..utils.api import pagination_params

    page, limit = pagination_params()
    if page is None:
        raise BadRequest("Invalid pagination")
    role = request.args.get("type")
    query = PartnerProfile.query.filter_by(verification_status="APPROVED")
    if role:
        if role not in OPERATIONS:
            raise BadRequest("Unsupported service type")
        query = query.filter_by(partner_type=role)
    else:
        query = query.filter(PartnerProfile.partner_type.in_(OPERATIONS))
    rows = [
        service_public(p)
        for p in query.order_by(PartnerProfile.id)
        if access(p)["allowed"]
    ]
    return response(
        rows[(page - 1) * limit : page * limit],
        pagination={
            "page": page,
            "limit": limit,
            "total": len(rows),
            "total_pages": (len(rows) + limit - 1) // limit,
        },
    )


@partner_services_bp.get("/partner-services/<partner_id>")
def service_detail(partner_id):
    profile = db.session.get(PartnerProfile, partner_id)
    if (
        not profile
        or profile.partner_type not in OPERATIONS
        or not access(profile)["allowed"]
    ):
        raise NotFound()
    return response(service_public(profile))


@partner_services_bp.post("/partner-services/<partner_id>/requests")
@auth_required()
def service_request(partner_id):
    profile = PartnerProfile.query.filter_by(id=partner_id).with_for_update().first()
    if (
        profile
        and profile.partner_type == "TOUR_GUIDE"
        and access(profile)["allowed"]
    ):
        from .guide_partners import create_guide_request

        return create_guide_request(profile, payload())
    if (
        not profile
        or profile.partner_type not in {"CAB", "OTHER"}
        or not access(profile)["allowed"]
    ):
        raise NotFound()
    if not profile.operations.get("available"):
        raise BadRequest("This partner is not currently accepting requests")
    data = payload()
    if (
        set(data) != {"message"}
        or not isinstance(data["message"], str)
        or not 1 <= len(data["message"].strip()) <= 1000
    ):
        fail("message", "Describe your request in up to 1000 characters")
    booking = Booking(
        user_id=get_jwt_identity(),
        service_type=profile.partner_type.lower(),
        service_id=profile.id,
        status="pending",
        booking_metadata={"message": data["message"]},
    )
    db.session.add(booking)
    db.session.commit()
    return response(
        booking.public(),
        "Request sent to partner. Price and availability are not guaranteed.",
        201,
    )
