from flask import Blueprint, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy.exc import IntegrityError

from .. import error_response, response
from ..extensions import db
from ..models import User, SavedPlace
from ..utils.api import auth_required, list_response
from ..schemas.common import model_payload

users_bp = Blueprint("users", __name__, url_prefix="/api/v1/users")


@users_bp.get("/me")
@auth_required()
def get_me():
    return response(db.session.get(User, get_jwt_identity()).public())


@users_bp.patch("/me")
@auth_required()
def update_me():
    user = db.session.get(User, get_jwt_identity())
    data = model_payload(User, {"name", "email", "language"})
    if "language" in data and data["language"] not in {"en-IN", "hi-IN", "mr-IN"}:
        return error_response(
            "VALIDATION_ERROR",
            "Invalid request",
            400,
            {"language": "Unsupported language"},
        )
    for field in ("name", "email", "language"):
        if field in data:
            setattr(user, field, data[field])
    db.session.commit()
    return response(user.public(), "Profile updated successfully")


@users_bp.delete("/me")
@auth_required()
def delete_me():
    user = db.session.get(User, get_jwt_identity())
    user.is_active = False
    db.session.commit()
    return response(None, "Account deactivated successfully")


@users_bp.get("/me/saved-places")
@auth_required()
def saved_places():
    return list_response(
        SavedPlace.query.filter_by(user_id=get_jwt_identity()).order_by(
            SavedPlace.created_at.desc()
        )
    )


@users_bp.post("/me/saved-places")
@auth_required()
def save_place():
    data = request.get_json(silent=True) or {}
    if not data.get("place_id") or data.get("place_type") not in {
        "restaurant",
        "hotel",
        "parking",
        "place",
    }:
        return error_response(
            "VALIDATION_ERROR", "place_id and a valid place_type are required", 400
        )
    saved = SavedPlace(
        user_id=get_jwt_identity(),
        place_id=data["place_id"],
        place_type=data["place_type"],
    )
    db.session.add(saved)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error_response("CONFLICT", "Place is already saved", 409)
    return response(saved.public(), "Place saved successfully", 201)


@users_bp.delete("/me/saved-places/<place_id>")
@auth_required()
def remove_saved_place(place_id):
    saved = SavedPlace.query.filter_by(
        user_id=get_jwt_identity(), place_id=place_id
    ).first()
    if not saved:
        return error_response("NOT_FOUND", "Saved place not found", 404)
    db.session.delete(saved)
    db.session.commit()
    return response(None, "Place removed successfully")
