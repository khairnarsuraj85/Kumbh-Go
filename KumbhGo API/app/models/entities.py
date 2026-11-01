import uuid
from datetime import datetime, timedelta, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db


def utc_now():
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = db.Column(
        db.DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class User(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), unique=True, nullable=False)
    email = db.Column(db.String(255), unique=True)
    language = db.Column(db.String(10), default="en-IN", nullable=False)
    role = db.Column(db.String(30), default="user", nullable=False)
    password_hash = db.Column(db.String(255))
    is_active = db.Column(db.Boolean, default=True, nullable=False)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return bool(
            self.password_hash and check_password_hash(self.password_hash, password)
        )

    def public(self):
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "language": self.language,
            "role": self.role,
            "account_role": "ADMIN" if self.role in {"admin", "super_admin"} else ("PARTNER" if self.role in {"business_owner", "driver"} else "USER"),
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
        }


class Restaurant(TimestampMixin, db.Model):
    business_id = db.Column(db.String(36), db.ForeignKey("business.id"), unique=True)
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text)
    category = db.Column(db.String(80), default="restaurant")
    food_type = db.Column(db.String(30), default="vegetarian")
    pure_veg = db.Column(db.Boolean, default=False)
    address = db.Column(db.String(255), nullable=False)
    area = db.Column(db.String(120))
    city = db.Column(db.String(120))
    pincode = db.Column(db.String(20))
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    phone = db.Column(db.String(20))
    opening_hours = db.Column(db.JSON, default=dict)
    cuisines = db.Column(db.JSON, default=list, nullable=True)
    seating_capacity = db.Column(db.Integer)
    price_range = db.Column(db.Integer)
    images = db.Column(db.JSON, default=list)
    is_open = db.Column(db.Boolean, default=True, nullable=False)
    is_active = db.Column(db.Boolean, default=True)

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class Hotel(TimestampMixin, db.Model):
    business_id = db.Column(db.String(36), db.ForeignKey("business.id"), unique=True)
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text)
    hotel_type = db.Column(db.String(30), default="hotel")
    address = db.Column(db.String(255), nullable=False)
    area = db.Column(db.String(120))
    city = db.Column(db.String(120))
    pincode = db.Column(db.String(20))
    phone = db.Column(db.String(20))
    check_in = db.Column(db.String(20))
    check_out = db.Column(db.String(20))
    amenities = db.Column(db.JSON, default=list, nullable=True)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    price_range = db.Column(db.Integer)
    images = db.Column(db.JSON, default=list)
    is_active = db.Column(db.Boolean, default=True)

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class Parking(TimestampMixin, db.Model):
    business_id = db.Column(db.String(36), db.ForeignKey("business.id"), unique=True)
    availability_at = db.Column(db.DateTime(timezone=True))
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    address = db.Column(db.String(255), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    car_capacity = db.Column(db.Integer, default=0)
    bike_capacity = db.Column(db.Integer, default=0)
    available_car_spaces = db.Column(db.Integer)
    available_bike_spaces = db.Column(db.Integer)
    price = db.Column(db.Integer)
    facility_type = db.Column(db.String(30), default="OTHER")
    description = db.Column(db.Text)
    area = db.Column(db.String(120))
    city = db.Column(db.String(120))
    pincode = db.Column(db.String(20))
    phone = db.Column(db.String(20))
    contact_person = db.Column(db.String(120))
    vehicle_capacities = db.Column(db.JSON, default=dict)
    available_by_vehicle = db.Column(db.JSON, default=dict)
    pricing = db.Column(db.JSON, default=dict)
    photos = db.Column(db.JSON, default=list)
    opening_hours = db.Column(db.JSON, default=dict)
    status = db.Column(db.String(30), default="unknown")

    def public(self):
        data = {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name not in {"updated_at", "contact_person"}
        }
        updated = self.availability_at
        if updated and updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
        if not updated or updated <= utc_now() - timedelta(minutes=15):
            data["status"] = "unknown"
            data["available_car_spaces"] = None
            data["available_bike_spaces"] = None
            data["available_by_vehicle"] = None
        return data

    def management_public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class Place(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(30), nullable=False)
    description = db.Column(db.Text)
    address = db.Column(db.String(255), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    phone = db.Column(db.String(20))
    is_active = db.Column(db.Boolean, default=True)

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class BusStop(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)

    def public(self):
        return {
            "id": self.id,
            "name": self.name,
            "latitude": self.latitude,
            "longitude": self.longitude,
        }


class BusRoute(TimestampMixin, db.Model):
    status_at = db.Column(db.DateTime(timezone=True))
    status_source = db.Column(db.String(255))
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    route_name = db.Column(db.String(160), nullable=False)
    route_number = db.Column(db.String(30))
    route_from = db.Column(db.String(120), nullable=False)
    route_to = db.Column(db.String(120), nullable=False)
    stops = db.Column(db.JSON, default=list)
    fare = db.Column(db.Integer)
    scheduled_times = db.Column(db.JSON, default=list)
    duration = db.Column(db.Integer)
    status = db.Column(db.String(30), default="unknown")

    def public(self):
        data = {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }
        data["from"] = data.pop("route_from")
        data["to"] = data.pop("route_to")
        return data


class KumbhUpdate(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(30), nullable=False)
    priority = db.Column(db.String(20), default="normal")
    source = db.Column(db.String(255), nullable=False)
    published_at = db.Column(db.DateTime(timezone=True), default=utc_now)
    expires_at = db.Column(db.DateTime(timezone=True))
    deep_link = db.Column(db.String(255))
    is_active = db.Column(db.Boolean, default=True)

    def public(self):
        return {
            column.name: (
                getattr(self, column.name).isoformat()
                if isinstance(getattr(self, column.name), datetime)
                else getattr(self, column.name)
            )
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class EmergencyContact(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(30), nullable=False)
    phone = db.Column(db.String(30), nullable=False)
    address = db.Column(db.String(255))
    description = db.Column(db.Text)
    is_active = db.Column(db.Boolean, default=True)

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class LostFoundItem(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    item_type = db.Column(db.String(20), nullable=False)
    description = db.Column(db.Text, nullable=False)
    location = db.Column(db.String(255), nullable=False)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    date_time = db.Column(db.DateTime(timezone=True), nullable=False)
    photo_url = db.Column(db.String(500))
    contact_method = db.Column(db.String(50), nullable=False)
    status = db.Column(db.String(20), default="reported")

    def public(self):
        return {
            column.name: (
                getattr(self, column.name).isoformat()
                if isinstance(getattr(self, column.name), datetime)
                else getattr(self, column.name)
            )
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class Booking(TimestampMixin, db.Model):
    driver_id = db.Column(db.String(36), db.ForeignKey("driver_profile.id"))
    ride_status = db.Column(db.String(30))
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    service_type = db.Column(db.String(30), nullable=False)
    service_id = db.Column(db.String(36), nullable=False)
    status = db.Column(db.String(20), default="pending")
    start_time = db.Column(db.DateTime(timezone=True))
    end_time = db.Column(db.DateTime(timezone=True))
    booking_metadata = db.Column("metadata", db.JSON, default=dict)

    def public(self):
        data = {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name not in {"updated_at", "metadata"}
        }
        data["metadata"] = self.booking_metadata
        if self.service_type == "hotel":
            from .catalog import Room

            room = db.session.get(Room, self.service_id)
            hotel = db.session.get(Hotel, room.hotel_id) if room else None
            data["name"] = (
                f"{hotel.name} · {room.name}" if hotel and room else "Hotel booking"
            )
        elif self.service_type == "parking":
            parking = db.session.get(Parking, self.service_id)
            data["name"] = parking.name if parking else "Parking booking"
        elif self.service_type == "tour_guide":
            data["name"] = (self.booking_metadata or {}).get("tour_title", "Guide inquiry")
        else:
            data["name"] = "Rickshaw ride"
        for key, value in data.items():
            if isinstance(value, datetime):
                # SQLite drops offsets; booking timestamps are stored in UTC.
                data[key] = (
                    value if value.tzinfo else value.replace(tzinfo=timezone.utc)
                ).isoformat()
        return data


class SavedPlace(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    place_id = db.Column(db.String(36), nullable=False)
    place_type = db.Column(db.String(30), nullable=False)
    __table_args__ = (
        db.UniqueConstraint("user_id", "place_id", name="uq_saved_place"),
    )

    def public(self):
        return {
            "id": self.id,
            "place_id": self.place_id,
            "place_type": self.place_type,
            "created_at": self.created_at.isoformat(),
        }


class Notification(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    type = db.Column(db.String(30), nullable=False)
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(20), default="normal")
    is_read = db.Column(db.Boolean, default=False)
    deep_link = db.Column(db.String(255))

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at"
        }


class Business(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    business_name = db.Column(db.String(160), nullable=False)
    owner_name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    email = db.Column(db.String(255))
    category = db.Column(db.String(30), nullable=False)
    address = db.Column(db.String(255), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    opening_hours = db.Column(db.JSON, default=dict)
    pricing = db.Column(db.JSON, default=dict)
    description = db.Column(db.Text)
    photos = db.Column(db.JSON, default=list)
    documents = db.Column(db.JSON, default=list)
    status = db.Column(db.String(20), default="pending")

    def public(self):
        return {
            column.name: getattr(self, column.name)
            for column in self.__table__.columns
            if column.name != "updated_at" and column.name != "owner_id"
        }
