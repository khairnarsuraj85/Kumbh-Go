from datetime import timedelta
from flask import Blueprint, current_app, request
from flask_jwt_extended import (
    get_jwt,
    get_jwt_identity,
    get_jwt_request_location,
    jwt_required,
    set_refresh_cookies,
    unset_jwt_cookies,
)
from werkzeug.security import generate_password_hash, check_password_hash
from sqlalchemy.exc import IntegrityError
from .. import error_response, response
from ..extensions import db, limiter
from ..models import User
from ..models.entities import utc_now
from ..models.security import AuthSession, OtpChallenge
from ..schemas.auth import RegisterSchema, LoginSchema, OtpSendSchema, OtpVerifySchema
from ..services.sessions import issue_tokens, aware
from ..services.providers import twilio
from ..utils.api import auth_required

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


def token_response(user, session=None, status=200, cookie_session=False):
    tokens = issue_tokens(user, session)
    web = cookie_session or request.headers.get("X-Client-Platform") == "web"
    refresh = tokens.pop("refresh_token") if web else tokens["refresh_token"]
    result, code = response(tokens, status=status)
    if web:
        set_refresh_cookies(result, refresh)
    return result, code


@auth_bp.post("/register")
@limiter.limit("5 per minute")
def register():
    data = RegisterSchema().load(request.get_json() or {})
    if User.query.filter_by(phone=data["phone"]).first() or (
        data["email"] and User.query.filter_by(email=data["email"]).first()
    ):
        return error_response(
            "CONFLICT", "A user with these credentials already exists", 409
        )
    user = User(
        name=data["name"].strip(),
        phone=data["phone"],
        email=data["email"],
        language=data["language"],
        role=data["account_type"],
    )
    user.set_password(data["password"])
    db.session.add(user)
    try:
        db.session.flush()
    except IntegrityError:
        # The pre-check above gives the usual fast response, while the unique
        # constraints remain authoritative when registrations race.
        db.session.rollback()
        return error_response(
            "CONFLICT", "A user with these credentials already exists", 409
        )
    return token_response(user, status=201)


@auth_bp.post("/login")
@limiter.limit("10 per minute")
def login():
    data = LoginSchema().load(request.get_json() or {})
    user = User.query.filter_by(phone=data["phone"]).first()
    if not user or not user.is_active or not user.check_password(data["password"]):
        return error_response("UNAUTHORIZED", "Invalid credentials", 401)
    return token_response(user)


@auth_bp.post("/development/admin-login")
@limiter.limit("10 per minute")
def development_admin_login():
    """Local development shortcut; deliberately unavailable in every other environment."""
    if (
        current_app.config["APP_ENV"] != "development"
        or not current_app.config["DEV_ADMIN_LOGIN_BYPASS"]
        or request.remote_addr not in {
        "127.0.0.1",
        "::1",
        }
    ):
        return error_response("NOT_FOUND", "Resource not found", 404)
    user = (
        User.query.filter(User.role.in_({"admin", "super_admin"}), User.is_active.is_(True))
        .order_by(User.created_at.asc())
        .first()
    )
    if not user:
        return error_response(
            "CONFLICT", "Create a local administrator before using development login", 409
        )
    return token_response(user, cookie_session=True)


@auth_bp.post("/refresh")
@limiter.limit("30 per minute")
@jwt_required(refresh=True, locations=["headers", "cookies"])
def refresh():
    user = db.session.get(User, get_jwt_identity())
    session = db.session.execute(
        db.select(AuthSession)
        .where(AuthSession.id == get_jwt()["sid"])
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()
    if session.revoked or aware(session.expires_at) <= utc_now():
        return error_response("UNAUTHORIZED", "Session expired; sign in again", 401)
    if session.refresh_jti != get_jwt()["jti"]:
        session.revoked = True
        db.session.commit()
        return error_response(
            "UNAUTHORIZED", "Refresh token was already used; sign in again", 401
        )
    return token_response(
        user, session, cookie_session=get_jwt_request_location() == "cookies"
    )


@auth_bp.get("/csrf")
@jwt_required(refresh=True, locations=["cookies"])
def csrf_token():
    # CORS restricts reading this value to the configured web origins. The
    # refresh JWT itself stays in a host-only HttpOnly cookie.
    return response({"csrf_token": get_jwt()["csrf"]})


@auth_bp.post("/logout")
@jwt_required()
def logout():
    session = db.session.get(AuthSession, get_jwt()["sid"])
    session.revoked = True
    db.session.commit()
    result, code = response(None, "Logout successful")
    unset_jwt_cookies(result)
    return result, code


@auth_bp.get("/me")
@auth_required()
def me():
    return response(db.session.get(User, get_jwt_identity()).public())


@auth_bp.post("/otp/send")
@limiter.limit("3 per minute; 10 per hour")
def otp_send():
    if not current_app.config["OTP_ENABLED"]:
        return error_response("SERVICE_UNAVAILABLE", "OTP service is not enabled", 503)
    data = OtpSendSchema().load(request.get_json() or {})
    provider = current_app.config["OTP_PROVIDER"]
    if provider == "twilio":
        if not twilio("Verifications", data["phone"]):
            return error_response(
                "SERVICE_UNAVAILABLE", "SMS delivery was not accepted", 503
            )
    elif provider != "mock":
        return error_response(
            "SERVICE_UNAVAILABLE", "OTP provider is not configured", 503
        )
    OtpChallenge.query.filter_by(phone=data["phone"], consumed=False).update(
        {"consumed": True}
    )
    challenge = OtpChallenge(
        phone=data["phone"],
        provider=provider,
        expires_at=utc_now() + timedelta(minutes=5),
        code_hash=generate_password_hash(current_app.config["OTP_MOCK_CODE"])
        if provider == "mock"
        else None,
    )
    db.session.add(challenge)
    db.session.commit()
    return response(
        {"challenge_id": challenge.id, "expires_in_seconds": 300, "provider": provider}
    )


@auth_bp.post("/otp/verify")
@limiter.limit("10 per minute")
def otp_verify():
    if not current_app.config["OTP_ENABLED"]:
        return error_response("SERVICE_UNAVAILABLE", "OTP service is not enabled", 503)
    data = OtpVerifySchema().load(request.get_json() or {})
    challenge = db.session.execute(
        db.select(OtpChallenge)
        .where(OtpChallenge.id == str(data["challenge_id"]))
        .with_for_update()
    ).scalar_one_or_none()
    if (
        not challenge
        or challenge.phone != data["phone"]
        or challenge.consumed
        or challenge.attempts >= 5
        or aware(challenge.expires_at) <= utc_now()
    ):
        return error_response("UNAUTHORIZED", "Invalid or expired OTP", 401)
    challenge.attempts += 1
    valid = (
        check_password_hash(challenge.code_hash, data["code"])
        if challenge.provider == "mock"
        else twilio("VerificationCheck", data["phone"], data["code"])
    )
    challenge.consumed = valid
    db.session.commit()
    user = User.query.filter_by(phone=data["phone"], is_active=True).first()
    if not valid or not user:
        return error_response("UNAUTHORIZED", "Invalid or expired OTP", 401)
    return token_response(user)
