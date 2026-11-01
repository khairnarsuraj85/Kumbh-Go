from datetime import datetime

from ..extensions import db
from .entities import TimestampMixin
from .security import uid


class PartnerBusService(TimestampMixin, db.Model):
    __tablename__ = "partner_bus_service"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    name = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(40), nullable=False)
    description = db.Column(db.Text, default="", nullable=False)
    operating_area = db.Column(db.String(255), nullable=False)
    pickup_locations = db.Column(db.JSON, default=list, nullable=False)
    dropoff_locations = db.Column(db.JSON, default=list, nullable=False)
    operating_days = db.Column(db.JSON, default=list, nullable=False)
    start_time = db.Column(db.String(5))
    end_time = db.Column(db.String(5))
    passenger_capacity = db.Column(db.Integer)
    accessibility_info = db.Column(db.String(500), default="", nullable=False)
    is_kumbh_service = db.Column(db.Boolean, default=False, nullable=False)
    service_start_date = db.Column(db.Date)
    service_end_date = db.Column(db.Date)
    is_active = db.Column(db.Boolean, default=False, nullable=False)

    def public(self):
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "description": self.description,
            "operating_area": self.operating_area,
            "pickup_locations": self.pickup_locations or [],
            "dropoff_locations": self.dropoff_locations or [],
            "operating_days": self.operating_days or [],
            "start_time": self.start_time,
            "end_time": self.end_time,
            "passenger_capacity": self.passenger_capacity,
            "accessibility_info": self.accessibility_info,
            "is_kumbh_service": self.is_kumbh_service,
            "service_start_date": self.service_start_date.isoformat()
            if self.service_start_date
            else None,
            "service_end_date": self.service_end_date.isoformat()
            if self.service_end_date
            else None,
            "is_active": self.is_active,
        }


class PartnerBusRoute(TimestampMixin, db.Model):
    __tablename__ = "partner_bus_route"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    service_id = db.Column(
        db.String(36), db.ForeignKey("partner_bus_service.id"), index=True
    )
    route_name = db.Column(db.String(160), nullable=False)
    route_code = db.Column(db.String(40))
    start_location = db.Column(db.String(160), nullable=False)
    destination = db.Column(db.String(160), nullable=False)
    stops = db.Column(db.JSON, default=list, nullable=False)
    departure_time = db.Column(db.String(5), nullable=False)
    estimated_arrival_time = db.Column(db.String(5))
    operating_days = db.Column(db.JSON, default=list, nullable=False)
    capacity = db.Column(db.Integer)
    pickup_rules = db.Column(db.String(500), default="", nullable=False)
    dropoff_rules = db.Column(db.String(500), default="", nullable=False)
    description = db.Column(db.Text, default="", nullable=False)
    status = db.Column(db.String(20), default="draft", nullable=False)

    def public(self):
        return {
            "id": self.id,
            "service_id": self.service_id,
            "route_name": self.route_name,
            "route_code": self.route_code,
            "start_location": self.start_location,
            "destination": self.destination,
            "stops": self.stops or [],
            "departure_time": self.departure_time,
            "estimated_arrival_time": self.estimated_arrival_time,
            "operating_days": self.operating_days or [],
            "capacity": self.capacity,
            "pickup_rules": self.pickup_rules,
            "dropoff_rules": self.dropoff_rules,
            "description": self.description,
            "status": self.status,
        }


class PartnerBusVehicle(TimestampMixin, db.Model):
    __tablename__ = "partner_bus_vehicle"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    display_name = db.Column(db.String(120), nullable=False)
    vehicle_type = db.Column(db.String(40), nullable=False)
    registration_number = db.Column(db.String(30), nullable=False)
    seating_capacity = db.Column(db.Integer, nullable=False)
    amenities = db.Column(db.JSON, default=list, nullable=False)
    accessibility_features = db.Column(db.String(500), default="", nullable=False)
    photos = db.Column(db.JSON, default=list, nullable=False)
    status = db.Column(db.String(20), default="inactive", nullable=False)

    def public(self):
        return {
            "id": self.id,
            "display_name": self.display_name,
            "vehicle_type": self.vehicle_type,
            "seating_capacity": self.seating_capacity,
            "amenities": self.amenities or [],
            "accessibility_features": self.accessibility_features,
            "photos": [f"/api/v1/uploads/{photo_id}" for photo_id in (self.photos or [])],
            "status": self.status,
            "registration_on_file": bool(self.registration_number),
        }

    def management_public(self):
        return {
            **self.public(),
            "photos": self.photos or [],
            "registration_number": self.registration_number,
        }


class PartnerBusTrip(TimestampMixin, db.Model):
    __tablename__ = "partner_bus_trip"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    route_id = db.Column(
        db.String(36), db.ForeignKey("partner_bus_route.id"), nullable=False, index=True
    )
    vehicle_id = db.Column(
        db.String(36), db.ForeignKey("partner_bus_vehicle.id"), nullable=False, index=True
    )
    departure_at = db.Column(db.DateTime(timezone=True), nullable=False)
    arrival_at = db.Column(db.DateTime(timezone=True))
    passenger_capacity = db.Column(db.Integer, nullable=False)
    status = db.Column(db.String(20), default="scheduled", nullable=False)

    def public(self, route=None, vehicle=None):
        def iso(value):
            return value.isoformat() if isinstance(value, datetime) else None

        return {
            "id": self.id,
            "route_id": self.route_id,
            "route_name": route.route_name if route else None,
            "vehicle_id": self.vehicle_id,
            "vehicle_name": vehicle.display_name if vehicle else None,
            "vehicle_type": vehicle.vehicle_type if vehicle else None,
            "vehicle_capacity": vehicle.seating_capacity if vehicle else None,
            "vehicle_amenities": vehicle.amenities or [] if vehicle else [],
            "vehicle_accessibility_features": vehicle.accessibility_features if vehicle else None,
            "vehicle_photos": [
                f"/api/v1/uploads/{photo_id}"
                for photo_id in (vehicle.photos or [])
            ] if vehicle else [],
            "departure_at": iso(self.departure_at),
            "arrival_at": iso(self.arrival_at),
            "passenger_capacity": self.passenger_capacity,
            "status": self.status,
        }

    def management_public(self, route=None, vehicle=None):
        return self.public(route=route, vehicle=vehicle)
