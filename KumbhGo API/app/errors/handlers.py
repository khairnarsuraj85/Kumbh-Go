from flask import current_app
from flask_jwt_extended.exceptions import JWTExtendedException
from werkzeug.exceptions import HTTPException
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from ..extensions import db

from .. import error_response


def register_error_handlers(app):
    @app.errorhandler(ValidationError)
    def validation_error(error):
        return error_response(
            "VALIDATION_ERROR", "Invalid request", 400, error.messages
        )

    @app.errorhandler(IntegrityError)
    def conflict(error):
        db.session.rollback()
        return error_response(
            "CONFLICT", "The operation conflicts with existing data", 409
        )

    @app.errorhandler(JWTExtendedException)
    def handle_jwt_error(error):
        return error_response("UNAUTHORIZED", str(error), 401)

    @app.errorhandler(HTTPException)
    def handle_http_error(error):
        mapping = {
            400: "VALIDATION_ERROR",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "NOT_FOUND",
            409: "CONFLICT",
            413: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
            503: "SERVICE_UNAVAILABLE",
        }
        return error_response(
            mapping.get(error.code, "INTERNAL_ERROR"), error.description, error.code
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(error):
        current_app.logger.exception("Unhandled application error")
        return error_response("INTERNAL_ERROR", "An internal error occurred", 500)
