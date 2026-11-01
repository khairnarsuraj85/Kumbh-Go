"""add tour guide profiles, tours and configured availability

Revision ID: e35a9d42bc10
Revises: c2a7f8110b36
Create Date: 2026-10-17

"""

from alembic import op
import sqlalchemy as sa


revision = "e35a9d42bc10"
down_revision = "c2a7f8110b36"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "partner_guide_tour",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("short_description", sa.String(280), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("start_location", sa.String(160), nullable=False),
        sa.Column("meeting_point", sa.String(255), nullable=False),
        sa.Column("end_location", sa.String(160), nullable=False),
        sa.Column("itinerary", sa.JSON(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("languages", sa.JSON(), nullable=False),
        sa.Column("min_group_size", sa.Integer(), nullable=False),
        sa.Column("max_group_size", sa.Integer()),
        sa.Column("tour_type", sa.String(20), nullable=False),
        sa.Column("accessibility_info", sa.String(1000), nullable=False),
        sa.Column("family_friendly", sa.Boolean(), nullable=False),
        sa.Column("senior_friendly", sa.Boolean(), nullable=False),
        sa.Column("included_services", sa.JSON(), nullable=False),
        sa.Column("excluded_services", sa.JSON(), nullable=False),
        sa.Column("visitor_instructions", sa.Text(), nullable=False),
        sa.Column("cancellation_policy", sa.String(1000), nullable=False),
        sa.Column("cover_photo_id", sa.String(36)),
        sa.Column("photos", sa.JSON(), nullable=False),
        sa.Column("pricing_unit", sa.String(20), nullable=False),
        sa.Column("price_rupees", sa.Integer()),
        sa.Column("is_starting_price", sa.Boolean(), nullable=False),
        sa.Column("additional_fees", sa.String(500), nullable=False),
        sa.Column("is_kumbh_tour", sa.Boolean(), nullable=False),
        sa.Column("service_start_date", sa.Date()),
        sa.Column("service_end_date", sa.Date()),
        sa.Column("walking_distance_km", sa.Float()),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("duration_minutes > 0", name="ck_guide_tour_duration"),
        sa.CheckConstraint("min_group_size > 0", name="ck_guide_tour_min_group"),
        sa.CheckConstraint(
            "max_group_size IS NULL OR max_group_size >= min_group_size",
            name="ck_guide_tour_group_range",
        ),
        sa.CheckConstraint("price_rupees IS NULL OR price_rupees >= 0", name="ck_guide_tour_price"),
        sa.CheckConstraint("walking_distance_km IS NULL OR walking_distance_km >= 0", name="ck_guide_tour_distance"),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name="ck_guide_tour_status"),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.ForeignKeyConstraint(["cover_photo_id"], ["upload.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_partner_guide_tour_partner_id", "partner_guide_tour", ["partner_id"])
    op.create_table(
        "partner_guide_availability",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("partner_id", sa.String(36), nullable=False),
        sa.Column("weekly_hours", sa.JSON(), nullable=False),
        sa.Column("unavailable_dates", sa.JSON(), nullable=False),
        sa.Column("daily_tour_limit", sa.Integer()),
        sa.Column("max_participants", sa.Integer()),
        sa.Column("service_start_date", sa.Date()),
        sa.Column("service_end_date", sa.Date()),
        sa.Column("is_paused", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("daily_tour_limit IS NULL OR daily_tour_limit > 0", name="ck_guide_daily_limit"),
        sa.CheckConstraint("max_participants IS NULL OR max_participants > 0", name="ck_guide_max_participants"),
        sa.ForeignKeyConstraint(["partner_id"], ["partner_profile.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("partner_id"),
    )


def downgrade():
    op.drop_table("partner_guide_availability")
    op.drop_index("ix_partner_guide_tour_partner_id", table_name="partner_guide_tour")
    op.drop_table("partner_guide_tour")
