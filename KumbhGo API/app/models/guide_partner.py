from .partners import TimestampMixin, uid
from ..extensions import db


class PartnerGuideTour(TimestampMixin, db.Model):
    __tablename__ = "partner_guide_tour"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, index=True
    )
    title = db.Column(db.String(160), nullable=False)
    short_description = db.Column(db.String(280), nullable=False, default="")
    description = db.Column(db.Text, nullable=False, default="")
    category = db.Column(db.String(40), nullable=False)
    start_location = db.Column(db.String(160), nullable=False)
    meeting_point = db.Column(db.String(255), nullable=False)
    end_location = db.Column(db.String(160), nullable=False, default="")
    itinerary = db.Column(db.JSON, nullable=False, default=list)
    duration_minutes = db.Column(db.Integer, nullable=False)
    languages = db.Column(db.JSON, nullable=False, default=list)
    min_group_size = db.Column(db.Integer, nullable=False, default=1)
    max_group_size = db.Column(db.Integer)
    tour_type = db.Column(db.String(20), nullable=False)
    accessibility_info = db.Column(db.String(1000), nullable=False, default="")
    family_friendly = db.Column(db.Boolean, nullable=False, default=False)
    senior_friendly = db.Column(db.Boolean, nullable=False, default=False)
    included_services = db.Column(db.JSON, nullable=False, default=list)
    excluded_services = db.Column(db.JSON, nullable=False, default=list)
    visitor_instructions = db.Column(db.Text, nullable=False, default="")
    cancellation_policy = db.Column(db.String(1000), nullable=False, default="")
    cover_photo_id = db.Column(db.String(36), db.ForeignKey("upload.id"))
    photos = db.Column(db.JSON, nullable=False, default=list)
    pricing_unit = db.Column(db.String(20), nullable=False)
    price_rupees = db.Column(db.Integer)
    is_starting_price = db.Column(db.Boolean, nullable=False, default=False)
    additional_fees = db.Column(db.String(500), nullable=False, default="")
    is_kumbh_tour = db.Column(db.Boolean, nullable=False, default=False)
    service_start_date = db.Column(db.Date())
    service_end_date = db.Column(db.Date())
    walking_distance_km = db.Column(db.Float)
    status = db.Column(db.String(20), nullable=False, default="draft")

    __table_args__ = (
        db.CheckConstraint("duration_minutes > 0", name="ck_guide_tour_duration"),
        db.CheckConstraint("min_group_size > 0", name="ck_guide_tour_min_group"),
        db.CheckConstraint(
            "max_group_size IS NULL OR max_group_size >= min_group_size",
            name="ck_guide_tour_group_range",
        ),
        db.CheckConstraint("price_rupees IS NULL OR price_rupees >= 0", name="ck_guide_tour_price"),
        db.CheckConstraint("walking_distance_km IS NULL OR walking_distance_km >= 0", name="ck_guide_tour_distance"),
        db.CheckConstraint("status IN ('draft', 'published', 'archived')", name="ck_guide_tour_status"),
    )

    def public(self):
        return {
            key: getattr(self, key)
            for key in (
                "id",
                "partner_id",
                "title",
                "short_description",
                "description",
                "category",
                "start_location",
                "meeting_point",
                "end_location",
                "itinerary",
                "duration_minutes",
                "languages",
                "min_group_size",
                "max_group_size",
                "tour_type",
                "accessibility_info",
                "family_friendly",
                "senior_friendly",
                "included_services",
                "excluded_services",
                "visitor_instructions",
                "cancellation_policy",
                "pricing_unit",
                "price_rupees",
                "is_starting_price",
                "additional_fees",
                "is_kumbh_tour",
                "service_start_date",
                "service_end_date",
                "walking_distance_km",
                "status",
            )
        }

    def management_public(self):
        data = self.public()
        data["cover_photo_id"] = self.cover_photo_id
        data["photos"] = self.photos
        return data


class PartnerGuideAvailability(TimestampMixin, db.Model):
    __tablename__ = "partner_guide_availability"

    id = db.Column(db.String(36), primary_key=True, default=uid)
    partner_id = db.Column(
        db.String(36), db.ForeignKey("partner_profile.id"), nullable=False, unique=True
    )
    weekly_hours = db.Column(db.JSON, nullable=False, default=dict)
    unavailable_dates = db.Column(db.JSON, nullable=False, default=list)
    daily_tour_limit = db.Column(db.Integer)
    max_participants = db.Column(db.Integer)
    service_start_date = db.Column(db.Date())
    service_end_date = db.Column(db.Date())
    is_paused = db.Column(db.Boolean, nullable=False, default=False)

    __table_args__ = (
        db.CheckConstraint(
            "daily_tour_limit IS NULL OR daily_tour_limit > 0",
            name="ck_guide_daily_limit",
        ),
        db.CheckConstraint(
            "max_participants IS NULL OR max_participants > 0",
            name="ck_guide_max_participants",
        ),
    )

    def public(self):
        return {
            "weekly_hours": self.weekly_hours,
            "unavailable_dates": self.unavailable_dates,
            "daily_tour_limit": self.daily_tour_limit,
            "max_participants": self.max_participants,
            "service_start_date": self.service_start_date.isoformat()
            if self.service_start_date
            else None,
            "service_end_date": self.service_end_date.isoformat()
            if self.service_end_date
            else None,
            "is_paused": self.is_paused,
            "booking_confirmation_required": True,
        }

    def management_public(self):
        data = self.public()
        data["id"] = self.id
        data["partner_id"] = self.partner_id
        return data
