import logging
import os
import re
import time
import uuid

from flask import Flask, g, jsonify, request

from .config import Config, validate_production
from .extensions import cors, db, jwt, limiter, migrate


def response(data=None, message="Success", status=200, pagination=None):
    body = {"success": True, "data": data, "message": message}
    if pagination is not None:
        body["pagination"] = pagination
    return jsonify(body), status


def error_response(code, message, status, fields=None):
    return jsonify(
        {
            "success": False,
            "error": {"code": code, "message": message, "fields": fields or {}},
        }
    ), status


def create_app(config_object=None):
    app = Flask(__name__)
    app.config.from_object(config_object or Config)
    app.config["APP_ENV"] = str(app.config.get("APP_ENV", "")).strip().lower()
    validate_production(app.config)
    app.config["JWT_COOKIE_SECURE"] = app.config["APP_ENV"] not in {
        "development",
        "testing",
    }

    sentry_dsn = os.getenv("SENTRY_DSN", "").strip()
    if sentry_dsn:
        import sentry_sdk
        from sentry_sdk.integrations.flask import FlaskIntegration
        from .services.monitoring import sanitize_event

        sentry_sdk.init(
            dsn=sentry_dsn,
            integrations=[FlaskIntegration()],
            environment=os.getenv("SENTRY_ENVIRONMENT", app.config["APP_ENV"]),
            release=os.getenv("SENTRY_RELEASE"),
            send_default_pii=False,
            before_send=sanitize_event,
            before_breadcrumb=lambda breadcrumb, hint: None,
            include_local_variables=False,
            max_request_body_size="never",
            traces_sample_rate=0,
        )

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(
        app,
        origins=app.config["CORS_ORIGINS"].split(","),
        supports_credentials=app.config["CORS_ORIGINS"] != "*",
    )
    limiter.init_app(app)

    from .models.security import AuthSession
    from .models import User
    from .models.entities import utc_now
    from .services.sessions import aware

    @jwt.token_in_blocklist_loader
    def revoked_token(header, claims):
        session = (
            db.session.get(AuthSession, claims.get("sid"))
            if claims.get("sid")
            else None
        )
        user = db.session.get(User, claims["sub"])
        return (
            not session
            or session.user_id != claims["sub"]
            or session.revoked
            or aware(session.expires_at) <= utc_now()
            or not user
            or not user.is_active
        )

    @jwt.revoked_token_loader
    @jwt.expired_token_loader
    def unavailable_token(header, claims):
        return error_response(
            "UNAUTHORIZED", "Session expired or revoked; sign in again", 401
        )

    @jwt.invalid_token_loader
    @jwt.unauthorized_loader
    def invalid_token(reason):
        return error_response("UNAUTHORIZED", "Authentication required", 401)

    @app.before_request
    def start_request():
        request_id = request.headers.get("X-Request-ID", "")
        g.request_id = (
            request_id
            if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", request_id)
            else str(uuid.uuid4())
        )
        g.started_at = time.perf_counter()

    @app.after_request
    def finish_request(result):
        result.headers["X-Request-ID"] = g.get("request_id", "")
        result.headers["X-Content-Type-Options"] = "nosniff"
        result.headers["X-Frame-Options"] = "DENY"
        result.headers["Referrer-Policy"] = "no-referrer"
        result.headers["Cache-Control"] = "no-store"
        if app.config["APP_ENV"] not in {"development", "testing"}:
            result.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        logging.getLogger("kumbh_mitra.request").info(
            "%s %s %s %.2fms request_id=%s",
            request.method,
            request.path,
            result.status_code,
            (time.perf_counter() - g.get("started_at", time.perf_counter())) * 1000,
            g.get("request_id", ""),
        )
        return result

    from .errors.handlers import register_error_handlers
    from .routes import register_routes

    register_error_handlers(app)
    register_routes(app)
    from .cli import register_cli

    register_cli(app)
    return app
