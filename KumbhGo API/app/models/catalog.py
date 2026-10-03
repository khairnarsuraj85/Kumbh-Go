from datetime import datetime
from ..extensions import db
from .entities import TimestampMixin
from .security import uid


class PublicMixin:
    def public(self):
        return {
            c.name: (
                getattr(self, c.name).isoformat()
                if isinstance(getattr(self, c.name), datetime)
                else getattr(self, c.name)
            )
            for c in self.__table__.columns
        }


class MenuItem(TimestampMixin, PublicMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    restaurant_id = db.Column(
        db.String(36), db.ForeignKey("restaurant.id"), nullable=False, index=True
    )
    name = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text)
    price = db.Column(db.Integer, nullable=False)
    is_available = db.Column(db.Boolean, default=True, nullable=False)


class Review(TimestampMixin, PublicMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    restaurant_id = db.Column(
        db.String(36), db.ForeignKey("restaurant.id"), nullable=False, index=True
    )
    user_id = db.Column(db.String(36), db.ForeignKey("user.id"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(1000), nullable=False)
    __table_args__ = (
        db.UniqueConstraint("user_id", "restaurant_id", name="uq_restaurant_review"),
    )


class Room(TimestampMixin, PublicMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    hotel_id = db.Column(
        db.String(36), db.ForeignKey("hotel.id"), nullable=False, index=True
    )
    name = db.Column(db.String(160), nullable=False)
    capacity = db.Column(db.Integer, nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    price = db.Column(db.Integer, nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    __table_args__ = (
        db.CheckConstraint(
            "capacity > 0 AND quantity > 0 AND price >= 0", name="ck_room_inventory"
        ),
    )


class HotelAvailability(TimestampMixin, PublicMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    room_id = db.Column(
        db.String(36), db.ForeignKey("room.id"), nullable=False, index=True
    )
    date = db.Column(db.Date, nullable=False)
    available = db.Column(db.Integer, nullable=False)
    __table_args__ = (
        db.UniqueConstraint("room_id", "date", name="uq_room_date"),
        db.CheckConstraint("available >= 0", name="ck_availability_nonnegative"),
    )


class DriverProfile(TimestampMixin, db.Model):
    id = db.Column(db.String(36), primary_key=True, default=uid)
    user_id = db.Column(
        db.String(36), db.ForeignKey("user.id"), nullable=False, unique=True
    )
    vehicle_number = db.Column(db.String(30), nullable=False)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    location_at = db.Column(db.DateTime(timezone=True))
    available = db.Column(db.Boolean, default=False, nullable=False)
    approved = db.Column(db.Boolean, default=False, nullable=False)

    def public(self):
        return {
            "id": self.id,
            "vehicle_number": self.vehicle_number,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "location_at": self.location_at.isoformat() if self.location_at else None,
        }
