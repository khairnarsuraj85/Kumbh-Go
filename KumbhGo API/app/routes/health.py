from flask import Blueprint, jsonify

from .. import response
from ..extensions import db

health_bp = Blueprint("health", __name__)


@health_bp.get("/")
def root():
    return response({"service": "kumbh-mitra-api", "version": "1.0.0"})


@health_bp.get("/api/v1/health")
def health():
    return response(
        {"status": "healthy", "service": "kumbh-mitra-api", "version": "1.0.0"}
    )


@health_bp.get("/api/v1/ready")
def ready():
    try:
        db.session.execute(db.text('SELECT id FROM "user" LIMIT 1'))
        return response({"status": "ready", "service": "kumbh-mitra-api"})
    except Exception:
        return {
            "success": False,
            "error": {
                "code": "SERVICE_UNAVAILABLE",
                "message": "Database is unavailable",
                "fields": {},
            },
        }, 503


@health_bp.get("/api/v1/docs")
@health_bp.get("/api/v1/openapi.json")
def docs():
    from ..services.openapi import specification

    return jsonify(specification())


@health_bp.get("/api/v1/docs/ui")
def swagger():
    return """<!doctype html><html><head><title>Kumbh Mitra API</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.31.0/swagger-ui.css"></head>
    <body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5.31.0/swagger-ui-bundle.js"></script>
    <script>SwaggerUIBundle({url:'/api/v1/openapi.json',dom_id:'#swagger-ui',persistAuthorization:false});</script></body></html>"""
