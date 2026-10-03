from functools import wraps

from flask import request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from .. import error_response, response
from ..extensions import db
from ..models import User


def current_user(model):
    identity = get_jwt_identity()
    return db.session.get(model, identity) if identity else None


def auth_required(roles=None):
    allowed = set(roles or [])

    def decorator(function):
        @wraps(function)
        def wrapped(*args, **kwargs):
            verify_jwt_in_request()
            user = current_user(User)
            if not user or not user.is_active:
                return error_response("UNAUTHORIZED", "User is unavailable", 401)
            if request.path.startswith("/api/v1/driver/"):
                from ..models.partners import PartnerProfile
                from ..services.partners import require_access
                profile = PartnerProfile.query.filter_by(user_id=user.id).first()
                if profile:
                    require_access(user.id)
                    if profile.partner_type != "AUTO_RICKSHAW":
                        return error_response("FORBIDDEN", "Auto rickshaw access required", 403)
            if allowed and user.role not in allowed and not (
                allowed == {"driver"} and request.path.startswith("/api/v1/driver/")
                and user.role == "business_owner" and profile
            ):
                return error_response(
                    "FORBIDDEN",
                    "You do not have permission to perform this action",
                    403,
                )
            return function(*args, **kwargs)

        return wrapped

    return decorator


def pagination_params():
    try:
        page = int(request.args.get("page", 1))
        limit = int(request.args.get("limit", 20))
        if page < 1 or not 1 <= limit <= 100:
            raise ValueError
    except ValueError:
        return None, None
    return page, limit


def paginated(query):
    page, limit = pagination_params()
    if page is None:
        return None, None, None
    result = query.paginate(page=page, per_page=limit, error_out=False)
    return (
        [item.public() for item in result.items],
        {
            "page": page,
            "limit": limit,
            "total": result.total,
            "total_pages": result.pages,
        },
        None,
    )


def list_response(query, message="Data fetched successfully"):
    items, pagination, _ = paginated(query)
    if items is None:
        return error_response(
            "VALIDATION_ERROR",
            "page and limit must be integers",
            400,
            {"page": "Invalid pagination"},
        )
    return response(items, message, pagination=pagination)
