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
from .bus_partners import bus_partners_bp, public_bus_partners_bp
from .guide_partners import guide_partners_bp, public_guides_bp
from .restaurant_orders import restaurant_orders_bp
from .payments import payments_bp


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
    app.register_blueprint(bus_partners_bp)
    app.register_blueprint(public_bus_partners_bp)
    app.register_blueprint(guide_partners_bp)
    app.register_blueprint(public_guides_bp)
    app.register_blueprint(restaurant_orders_bp)
    app.register_blueprint(payments_bp)
