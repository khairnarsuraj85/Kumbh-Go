import secrets
from datetime import date, timedelta
import click
from .extensions import db
from .models import User, Restaurant, Hotel, Place, Parking
from .models.catalog import Room, HotelAvailability
from .services.notifications import deliver_pending


def register_cli(app):
    @app.cli.command("create-admin")
    @click.option("--name", prompt=True)
    @click.option("--phone", prompt=True)
    @click.option("--password", prompt=True, hide_input=True, confirmation_prompt=True)
    def create_admin(name, phone, password):
        from .schemas.auth import RegisterSchema

        RegisterSchema().load({"name": name, "phone": phone, "password": password})
        if User.query.filter_by(phone=phone).first():
            raise click.ClickException(
                "Phone already exists; no role changes were made"
            )
        user = User(name=name, phone=phone, role="admin")
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        click.echo("Administrator created.")

    @app.cli.command("create-driver")
    @click.option("--name", prompt=True)
    @click.option("--phone", prompt=True)
    @click.option("--password", prompt=True, hide_input=True, confirmation_prompt=True)
    def create_driver(name, phone, password):
        from .schemas.auth import RegisterSchema

        RegisterSchema().load({"name": name, "phone": phone, "password": password})
        if User.query.filter_by(phone=phone).first():
            raise click.ClickException(
                "Phone already exists; no role changes were made"
            )
        user = User(name=name, phone=phone, role="driver")
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        click.echo("Driver created. Vehicle approval is still required.")

    @app.cli.command("deliver-notifications")
    def deliver_notifications():
        if not app.config["EXPO_ACCESS_TOKEN"]:
            raise click.ClickException(
                "Set EXPO_ACCESS_TOKEN before delivering push notifications"
            )
        click.echo(f"Provider accepted {deliver_pending()} notifications.")

    @app.cli.command("seed-demo")
    def seed_demo():
        if app.config["APP_ENV"] == "production":
            raise click.ClickException("Demo seeding is disabled in production")
        if Hotel.query.filter_by(name="Demo Pilgrim Stay").first():
            click.echo("Demo records already exist.")
            return
        hotel = Hotel(
            name="Demo Pilgrim Stay",
            address="Sample address — not a real business",
            latitude=19.998,
            longitude=73.790,
            price_range=500,
            description="Development sample only.",
        )
        db.session.add(hotel)
        db.session.flush()
        room = Room(
            hotel_id=hotel.id, name="Demo twin room", price=500, capacity=2, quantity=3
        )
        db.session.add(room)
        db.session.flush()
        for i in range(60):
            db.session.add(
                HotelAvailability(
                    room_id=room.id, date=date.today() + timedelta(days=i), available=3
                )
            )
        db.session.add(
            Restaurant(
                name="Demo Satvik Kitchen",
                address="Sample address — not a real business",
                latitude=19.9975,
                longitude=73.7898,
                price_range=120,
                pure_veg=True,
                description="Development sample only.",
            )
        )
        db.session.add(
            Place(
                name="Demo Ghat Meeting Point",
                category="temple",
                address="Sample location",
                latitude=20.001,
                longitude=73.791,
                description="Map testing only. Not an official meeting point.",
            )
        )
        db.session.add(
            Parking(
                name="Demo Parking",
                address="Sample location",
                latitude=20.003,
                longitude=73.792,
                car_capacity=10,
                price=50,
            )
        )
        db.session.commit()
        click.echo(
            "Clearly labelled demo listings created. No official announcements or emergency numbers were seeded."
        )

    @app.cli.command("generate-secret")
    def generate_secret():
        click.echo(secrets.token_urlsafe(48))
