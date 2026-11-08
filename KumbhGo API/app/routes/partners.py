from flask import Blueprint
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import BadRequest, Conflict, NotFound, Forbidden
from .. import response
from ..extensions import db
from ..models import User, Business
from ..models.security import Upload
from ..models.partners import (
    PartnerProfile,
    PartnerDocument,
    PartnerSubscription,
)
from ..schemas.common import payload, fail, coordinates
from ..services.partner_catalog import (
    COMMON_FIELDS,
    PARKING_PRICING_MODELS,
    ROLE_DATA,
    catalog,
    field_definition,
)
from ..services.partners import access, plan, start_trial, require_access
from ..utils.api import auth_required
from .management import audit

partners_bp = Blueprint("partners", __name__, url_prefix="/api/v1")
PARTNER_ROLES = {"business_owner", "driver", "admin", "super_admin"}
ADMIN_ROLES = {"admin", "super_admin"}
EDITABLE = {"DRAFT", "REJECTED", "RESUBMISSION_REQUIRED"}


def own_profile(lock=False):
    query = PartnerProfile.query.filter_by(user_id=get_jwt_identity())
    item = (query.with_for_update() if lock else query).first()
    if not item:
        raise NotFound("Complete partner setup first")
    return item


def public(profile):
    return {
        "id": profile.id,
        "partner_type": profile.partner_type,
        "business_id": profile.business_id,
        "common": profile.common,
        "details": profile.details,
        "operations": profile.operations,
        "verification_status": profile.verification_status,
        "review_note": profile.review_note,
        "updated_at": profile.updated_at.isoformat() if profile.updated_at else None,
        "documents": [
            {"document_type": d.document_type, "upload_id": d.upload_id}
            for d in PartnerDocument.query.filter_by(partner_id=profile.id)
        ],
        "access": access(profile),
    }


def validate_fields(data, definitions, required=False, role=None):
    if not isinstance(data, dict):
        fail("fields", "An object is required")
    allowed = {item[0] for item in definitions}
    if definitions is COMMON_FIELDS:
        allowed.add("profile_photo")
    if role == "BUS":
        # Accept the first bus draft shape during resubmission without showing
        # its single-vehicle fields in the new operator setup form.
        allowed.update({"vehicle_number", "route", "schedule"})
    if set(data) - allowed:
        fail("fields", "Unknown or protected fields")
    field_specs = {
        definition[0]: field_definition(definition, role) for definition in definitions
    }
    for key, value in data.items():
        spec = field_specs.get(key, {})
        kind = spec.get("kind", "text")
        options = spec.get("options", [])
        if key in {"latitude", "longitude"}:
            coordinates(
                {
                    "latitude": data.get("latitude", 0),
                    "longitude": data.get("longitude", 0),
                }
            )
        elif kind == "multiselect" and isinstance(value, list):
            if (
                len(value) > 30
                or any(not isinstance(item, str) or not item.strip() or len(item) > 80 for item in value)
                or len(set(value)) != len(value)
                or (options and any(item not in options for item in value))
            ):
                fail(key, "Choose supported options")
        elif kind == "gallery" and isinstance(value, list):
            if len(value) > 20 or any(not isinstance(item, str) or len(item) > 600 for item in value):
                fail(key, "Use at most 20 supported photo references")
        elif not isinstance(value, str) or len(value) > (
            20
            if key in {"phone", "contact_number"}
            else 255
            if key in {"address", "email"}
            else 120
            if key in {"full_name", "business_name"}
            else 1000
        ):
            fail(key, "Text is too long or invalid")
        elif (key in {"phone", "contact_number"} or kind == "phone") and value:
            import re

            if not re.fullmatch(r"\+?[1-9][0-9]{9,14}", value):
                fail(key, "Use an international phone number")
        elif key == "email" and value:
            from marshmallow.validate import Email

            Email()(value)
        elif kind == "select" and options and value not in options:
            fail(key, "Choose a supported option")
        elif key == "profile_photo" and value:
            upload = db.session.get(Upload, value)
            if (
                not upload
                or upload.owner_id != get_jwt_identity()
                or upload.purpose != "photo"
                or not upload.is_public
            ):
                fail(key, "Use your own uploaded profile photo")
    if role == "PARKING":
        from ..services.partner_catalog import (
            MEDIA_CATEGORIES,
            PARKING_VEHICLE_CATEGORIES,
        )

        photos = data.get("facility_photos", [])
        if photos:
            if not isinstance(photos, list) or len(photos) > 20:
                fail("facility_photos", "Use at most 20 categorized facility photos")
            for value in photos:
                if not isinstance(value, str) or "::" not in value:
                    fail("facility_photos", "Choose a supported facility photo")
                category, url = value.split("::", 1)
                prefix = "/api/v1/uploads/"
                upload = (
                    db.session.get(Upload, url[len(prefix):])
                    if url.startswith(prefix)
                    else None
                )
                if (
                    category not in MEDIA_CATEGORIES["PARKING"]
                    or not upload
                    or upload.owner_id != get_jwt_identity()
                    or upload.purpose != "photo"
                    or not upload.is_public
                ):
                    fail("facility_photos", "Use your own public upload and a supported photo category")

        for category in PARKING_VEHICLE_CATEGORIES:
            capacity = data.get(f"{category}_capacity", "")
            amount = data.get(f"{category}_rate_amount", "")
            duration = data.get(f"{category}_rate_duration", "")
            description = data.get(f"{category}_rate_description", "")
            for key, value in (
                (f"{category}_capacity", capacity),
                (f"{category}_rate_amount", amount),
            ):
                if value != "" and (not isinstance(value, str) or not value.isdigit()):
                    fail(key, "Use a whole non-negative number")
            if duration != "" and (
                not isinstance(duration, str)
                or not duration.isdigit()
                or int(duration) < 1
            ):
                fail(f"{category}_rate_duration", "Use a positive whole number of minutes")
            if description != "" and (
                not isinstance(description, str) or len(description) > 120
            ):
                fail(f"{category}_rate_description", "Use a short custom rate description")
    if required:
        for definition in definitions:
            spec = field_definition(definition, role)
            key = spec["key"]
            if not spec["required"]:
                continue
            value = data.get(key)
            if (
                key not in data
                or value is None
                or value == ""
                or isinstance(value, list)
                and not value
                or isinstance(value, str)
                and not value.strip()
            ):
                fail(key, "This field is required")
        if role == "PARKING":
            categories = data.get("vehicle_types", [])
            if not categories:
                fail("vehicle_types", "Select at least one vehicle category")
            for category in categories:
                value = data.get(f"{category}_capacity", "")
                if (
                    not isinstance(value, str)
                    or not value.isdigit()
                    or int(value) < 1
                ):
                    fail(
                        f"{category}_capacity",
                        "Enter a positive whole space count for each selected category",
                    )
                model = data.get(f"{category}_rate_model", "")
                amount = data.get(f"{category}_rate_amount", "")
                duration = data.get(f"{category}_rate_duration", "")
                description = data.get(f"{category}_rate_description", "")
                if model not in PARKING_PRICING_MODELS:
                    fail(f"{category}_rate_model", "Choose a pricing model for each selected category")
                if not isinstance(amount, str) or not amount.isdigit():
                    fail(f"{category}_rate_amount", "Enter a whole rupee rate for each selected category")
                if model == "fixed_duration" and (
                    not isinstance(duration, str)
                    or not duration.isdigit()
                    or int(duration) < 1
                ):
                    fail(f"{category}_rate_duration", "Enter a positive rate duration in minutes")
                if model == "other" and not description.strip():
                    fail(f"{category}_rate_description", "Describe the custom rate unit")
    if role == "TOUR_GUIDE" and "years_experience" in data and data["years_experience"]:
        value = data["years_experience"]
        if not isinstance(value, str) or not value.isdigit() or int(value) > 80:
            fail("years_experience", "Use a whole number from 0 to 80")


@partners_bp.get("/partners/catalog")
def partner_catalog():
    return response(
        {
            "roles": catalog(),
            "common_fields": [field_definition(item) for item in COMMON_FIELDS],
            "plan": plan().public(),
        }
    )


@partners_bp.get("/partners/me")
@auth_required(PARTNER_ROLES)
def get_partner():
    item = PartnerProfile.query.filter_by(user_id=get_jwt_identity()).first()
    return response(public(item) if item else None)


@partners_bp.put("/partners/me")
@auth_required(PARTNER_ROLES)
def save_partner():
    data = payload()
    if set(data) - {"partner_type", "common", "details"}:
        fail("_schema", "Unknown or protected fields")
    user = db.session.execute(
        db.select(User).where(User.id == get_jwt_identity()).with_for_update()
    ).scalar_one()
    item = PartnerProfile.query.filter_by(user_id=user.id).first()
    role = data.get("partner_type", item.partner_type if item else None)
    if not isinstance(role, str) or role not in ROLE_DATA:
        fail("partner_type", "Choose a supported partner type")
    if item and item.verification_status not in EDITABLE:
        raise Conflict(
            "Reviewed details are locked. Request resubmission from support before changing them."
        )
    common, details = (
        data.get("common", item.common if item else {}),
        data.get("details", item.details if item else {}),
    )
    validate_fields(common, COMMON_FIELDS)
    validate_fields(details, ROLE_DATA[role][2], role=role)
    if not item:
        item = PartnerProfile(user_id=user.id, partner_type=role)
        db.session.add(item)
        db.session.flush()
    if item.partner_type != role:
        PartnerDocument.query.filter_by(partner_id=item.id).delete()
    item.partner_type, item.common, item.details = role, common, details
    item.verification_status, item.review_note = "DRAFT", ""
    db.session.commit()
    return response(public(item))


@partners_bp.put("/partners/me/documents/<document_type>")
@auth_required(PARTNER_ROLES)
def attach_document(document_type):
    item = own_profile(True)
    if item.verification_status not in EDITABLE:
        raise Conflict("Documents are locked while under review")
    if document_type not in ROLE_DATA[item.partner_type][3]:
        raise BadRequest("Unsupported document type")
    data = payload()
    if set(data) != {"upload_id"} or not isinstance(data["upload_id"], str):
        fail("upload_id", "An owned private upload is required")
    upload = db.session.get(Upload, data["upload_id"])
    if (
        not upload
        or upload.owner_id != item.user_id
        or upload.purpose != "business_document"
        or upload.is_public
    ):
        raise Forbidden("Only your own private business documents may be attached")
    doc = PartnerDocument.query.filter_by(
        partner_id=item.id, document_type=document_type
    ).first()
    if not doc:
        doc = PartnerDocument(partner_id=item.id, document_type=document_type)
        db.session.add(doc)
    doc.upload_id = upload.id
    db.session.commit()
    return response(public(item))


@partners_bp.post("/partners/me/submit")
@auth_required(PARTNER_ROLES)
def submit():
    item = own_profile(True)
    if item.verification_status not in EDITABLE:
        raise Conflict("Application is already submitted")
    validate_fields(item.common, COMMON_FIELDS, True)
    validate_fields(item.details, ROLE_DATA[item.partner_type][2], True, role=item.partner_type)
    submitted = {
        d.document_type for d in PartnerDocument.query.filter_by(partner_id=item.id)
    }
    required_documents = {
        doc
        for doc in ROLE_DATA[item.partner_type][3]
        if item.partner_type not in {"BUS", "TOUR_GUIDE"} or doc == "identity"
    }
    if required_documents - submitted:
        fail("documents", "Upload every required document before submitting")
    common = item.common
    if not item.business_id:
        business = Business(owner_id=item.user_id)
        db.session.add(business)
    else:
        business = db.session.get(Business, item.business_id)
    business.business_name, business.owner_name = (
        common["business_name"],
        common["full_name"],
    )
    business.phone, business.email = common["phone"], common["email"]
    business.address, business.latitude, business.longitude = (
        common["address"],
        common["latitude"],
        common["longitude"],
    )
    business.category, business.status = ROLE_DATA[item.partner_type][1], "pending"
    db.session.flush()
    item.business_id, item.verification_status = business.id, "PENDING"
    audit("partner.submitted", item.id)
    db.session.commit()
    return response(public(item))


@partners_bp.get("/partners/me/dashboard")
@auth_required(PARTNER_ROLES)
def dashboard():
    item = require_access(get_jwt_identity())
    return response(
        {
            "partner": public(item),
            "features": next(
                r["features"] for r in catalog() if r["type"] == item.partner_type
            ),
        }
    )


@partners_bp.post("/partners/me/subscription/cancel")
@auth_required(PARTNER_ROLES)
def cancel_subscription():
    item = own_profile(True)
    subscription = PartnerSubscription.query.filter_by(partner_id=item.id).first()
    if not subscription:
        raise Conflict("Subscription has not started")
    from ..models.partners import StoreSubscriptionPurchase
    if StoreSubscriptionPurchase.query.filter_by(partner_id=item.id).first():
        raise Conflict("Manage or cancel this subscription through the app store")
    subscription.status = "CANCELLED"
    audit("subscription.cancelled", item.id)
    db.session.commit()
    return response(public(item))


@partners_bp.get("/admin/partners")
@auth_required(ADMIN_ROLES)
def applications():
    # Deliberate bounded pagination; sensitive documents require separate authorized download.
    from ..utils.api import pagination_params

    page, limit = pagination_params()
    if page is None:
        raise BadRequest("Invalid pagination")
    result = PartnerProfile.query.order_by(PartnerProfile.updated_at.desc()).paginate(
        page=page, per_page=limit
    )
    return response(
        [public(p) for p in result.items],
        pagination={
            "page": page,
            "limit": limit,
            "total": result.total,
            "total_pages": result.pages,
        },
    )


@partners_bp.post("/admin/partners/<partner_id>/verification")
@auth_required(ADMIN_ROLES)
def review(partner_id):
    item = PartnerProfile.query.filter_by(id=partner_id).with_for_update().first()
    if not item:
        raise NotFound()
    data = payload()
    if set(data) - {"status", "note"}:
        fail("_schema", "Unknown fields")
    transitions = {
        "PENDING": {"UNDER_REVIEW", "APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"},
        "UNDER_REVIEW": {"APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"},
        "APPROVED": {"SUSPENDED", "RESUBMISSION_REQUIRED"},
        "SUSPENDED": {"APPROVED", "RESUBMISSION_REQUIRED"},
    }
    status = data.get("status")
    if not isinstance(status, str) or status not in transitions.get(
        item.verification_status, set()
    ):
        raise Conflict("Invalid verification transition")
    note = data.get("note", "")
    if not isinstance(note, str) or len(note) > 1000:
        fail("note", "Use text up to 1000 characters")
    if (
        status in {"REJECTED", "RESUBMISSION_REQUIRED", "SUSPENDED"}
        and not note.strip()
    ):
        fail("note", "Explain the next action for the partner")
    item.verification_status, item.review_note = status, note
    if status == "APPROVED":
        start_trial(item)
    if item.partner_type == "AUTO_RICKSHAW":
        from ..models.catalog import DriverProfile

        driver = DriverProfile.query.filter_by(user_id=item.user_id).first()
        if not driver and status == "APPROVED":
            driver = DriverProfile(
                user_id=item.user_id, vehicle_number=item.details["vehicle_number"]
            )
            db.session.add(driver)
        if driver:
            driver.approved = status == "APPROVED"
            driver.available = False
    if item.business_id:
        from .admin import sync_business_status

        sync_business_status(
            db.session.get(Business, item.business_id),
            "approved" if status == "APPROVED" else "pending",
        )
    audit("partner.verification." + status.lower(), item.id)
    db.session.commit()
    return response(public(item))


@partners_bp.post("/admin/partners/<partner_id>/subscription")
@auth_required(ADMIN_ROLES)
def billing(partner_id):
    item = PartnerProfile.query.filter_by(id=partner_id).with_for_update().first()
    if not item:
        raise NotFound()
    data = payload()
    if set(data) - {"status", "billing_reference"}:
        fail("_schema", "Unknown fields")
    status = data.get("status")
    if not isinstance(status, str) or status not in {
        "ACTIVE",
        "PAST_DUE",
        "SUSPENDED",
        "CANCELLED",
    }:
        fail("status", "Unsupported billing status")
    subscription = PartnerSubscription.query.filter_by(partner_id=item.id).first()
    if not subscription:
        raise Conflict("Verification must start the subscription first")
    if status == "ACTIVE":
        raise Conflict("Active subscriptions must be verified through the configured app store")
    subscription.status = status
    audit("subscription." + status.lower(), item.id)
    db.session.commit()
    return response(public(item))
