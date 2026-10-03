from flask import Blueprint
from flask_jwt_extended import get_jwt_identity
from werkzeug.exceptions import NotFound
from .. import response
from ..extensions import db
from ..models.partners import JourneyPlan
from ..schemas.common import payload, fail
from ..utils.api import auth_required, list_response

journeys_bp = Blueprint("journeys", __name__, url_prefix="/api/v1/journeys")
OPTIONS = {
    "arrival": ["Nashik Road Railway Station", "CBS", "Nashik Airport", "Other"],
    "transport": ["Auto", "Cab", "Bus", "Other"],
    "stay": ["Hotel", "Lodge", "Guest house", "Other"],
    "food": ["Vegetarian", "Pure vegetarian", "No preference"],
    "places": [
        "Ghats",
        "Temples",
        "Pilgrimage sites",
        "Kumbh areas",
        "Nearby attractions",
    ],
}


@journeys_bp.get("/options")
def options():
    return response(OPTIONS)


def preferences():
    data = payload()
    if set(data) != {"preferences"} or not isinstance(data["preferences"], dict):
        fail("preferences", "An object is required")
    result = data["preferences"]
    if set(result) - set(OPTIONS):
        fail("preferences", "Unknown preference")
    for key, value in result.items():
        if key == "places":
            if (
                not isinstance(value, list)
                or len(value) > len(OPTIONS[key])
                or any(not isinstance(v, str) or v not in OPTIONS[key] for v in value)
            ):
                fail(key, "Select supported places")
        elif not isinstance(value, str) or value not in OPTIONS[key]:
            fail(key, "Select a supported option")
    return result


@journeys_bp.get("")
@auth_required()
def list_plans():
    return list_response(
        JourneyPlan.query.filter_by(user_id=get_jwt_identity()).order_by(
            JourneyPlan.updated_at.desc()
        )
    )


@journeys_bp.post("")
@auth_required()
def create_plan():
    item = JourneyPlan(user_id=get_jwt_identity(), preferences=preferences())
    db.session.add(item)
    db.session.commit()
    return response(
        item.public(), "Journey draft saved. No bookings have been made.", 201
    )


@journeys_bp.put("/<plan_id>")
@auth_required()
def update_plan(plan_id):
    item = JourneyPlan.query.filter_by(id=plan_id, user_id=get_jwt_identity()).first()
    if not item:
        raise NotFound()
    item.preferences = preferences()
    db.session.commit()
    return response(item.public())


@journeys_bp.delete("/<plan_id>")
@auth_required()
def delete_plan(plan_id):
    item = JourneyPlan.query.filter_by(id=plan_id, user_id=get_jwt_identity()).first()
    if not item:
        raise NotFound()
    db.session.delete(item)
    db.session.commit()
    return response(None)
