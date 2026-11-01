"""add owner-managed bus services, routes, vehicles and trips

Revision ID: c2a7f8110b36
Revises: f410bc2d7a61
Create Date: 2026-10-17

"""

from alembic import op
import sqlalchemy as sa


revision = "c2a7f8110b36"
down_revision = "f410bc2d7a61"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "partner_bus_service",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("operating_area", sa.String(255), nullable=False),
        sa.Column("pickup_locations", sa.JSON(), nullable=False),
        sa.Column("dropoff_locations", sa.JSON(), nullable=False),
        sa.Column("operating_days", sa.JSON(), nullable=False),
        sa.Column("start_time", sa.String(5)),
        sa.Column("end_time", sa.String(5)),
        sa.Column("passenger_capacity", sa.Integer()),
        sa.Column("accessibility_info", sa.String(500), nullable=False),
        sa.Column("is_kumbh_service", sa.Boolean(), nullable=False),
        sa.Column("service_start_date", sa.Date()),
        sa.Column("service_end_date", sa.Date()),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_partner_bus_service_partner_id", "partner_bus_service", ["partner_id"])
    op.create_table(
        "partner_bus_route",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("service_id", sa.String(36)),
        sa.Column("route_name", sa.String(160), nullable=False),
        sa.Column("route_code", sa.String(40)),
        sa.Column("start_location", sa.String(160), nullable=False),
        sa.Column("destination", sa.String(160), nullable=False),
        sa.Column("stops", sa.JSON(), nullable=False),
        sa.Column("departure_time", sa.String(5), nullable=False),
        sa.Column("estimated_arrival_time", sa.String(5)),
        sa.Column("operating_days", sa.JSON(), nullable=False),
        sa.Column("capacity", sa.Integer()),
        sa.Column("pickup_rules", sa.String(500), nullable=False),
        sa.Column("dropoff_rules", sa.String(500), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.ForeignKeyConstraint(["service_id"], ["partner_bus_service.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_partner_bus_route_partner_id", "partner_bus_route", ["partner_id"])
    op.create_index("ix_partner_bus_route_service_id", "partner_bus_route", ["service_id"])
    op.create_table(
        "partner_bus_vehicle",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("display_name", sa.String(120), nullable=False),
        sa.Column("vehicle_type", sa.String(40), nullable=False),
        sa.Column("registration_number", sa.String(30), nullable=False),
        sa.Column("seating_capacity", sa.Integer(), nullable=False),
        sa.Column("amenities", sa.JSON(), nullable=False),
        sa.Column("accessibility_features", sa.String(500), nullable=False),
        sa.Column("photos", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_partner_bus_vehicle_partner_id", "partner_bus_vehicle", ["partner_id"])
    op.create_table(
        "partner_bus_trip",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("route_id", sa.String(36), nullable=False),
        sa.Column("vehicle_id", sa.String(36), nullable=False),
        sa.Column("departure_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("arrival_at", sa.DateTime(timezone=True)),
        sa.Column("passenger_capacity", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.ForeignKeyConstraint(["route_id"], ["partner_bus_route.id"]),
        sa.ForeignKeyConstraint(["vehicle_id"], ["partner_bus_vehicle.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_partner_bus_trip_partner_id", "partner_bus_trip", ["partner_id"])
    op.create_index("ix_partner_bus_trip_route_id", "partner_bus_trip", ["route_id"])
    op.create_index("ix_partner_bus_trip_vehicle_id", "partner_bus_trip", ["vehicle_id"])


def downgrade():
    op.drop_index("ix_partner_bus_trip_vehicle_id", table_name="partner_bus_trip")
    op.drop_index("ix_partner_bus_trip_route_id", table_name="partner_bus_trip")
    op.drop_index("ix_partner_bus_trip_partner_id", table_name="partner_bus_trip")
    op.drop_table("partner_bus_trip")
    op.drop_index("ix_partner_bus_vehicle_partner_id", table_name="partner_bus_vehicle")
    op.drop_table("partner_bus_vehicle")
    op.drop_index("ix_partner_bus_route_service_id", table_name="partner_bus_route")
    op.drop_index("ix_partner_bus_route_partner_id", table_name="partner_bus_route")
    op.drop_table("partner_bus_route")
    op.drop_index("ix_partner_bus_service_partner_id", table_name="partner_bus_service")
    op.drop_table("partner_bus_service")
