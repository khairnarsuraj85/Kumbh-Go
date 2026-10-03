from .health import health_bp
from .auth import auth_bp
from .users import users_bp
from .public import public_bp
from .operations import operations_bp
from .admin import admin_bp
from .business import business_bp
from .uploads import uploads_bp
from .management import management_bp
from .partners import partners_bp
from .journeys import journeys_bp
from .partner_services import partner_services_bp


def register_routes(app):
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(public_bp)
    app.register_blueprint(operations_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(business_bp)
    app.register_blueprint(uploads_bp)
    app.register_blueprint(management_bp)
    app.register_blueprint(partners_bp)
    app.register_blueprint(journeys_bp)
    app.register_blueprint(partner_services_bp)
