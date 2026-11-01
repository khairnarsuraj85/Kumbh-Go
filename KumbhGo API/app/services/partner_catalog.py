"""One catalog drives partner forms, document requirements and dashboards."""

# Field tuple: (key, label, kind, required, options). The first three elements
# remain stable for older internal callers that only need a key and a label.
COMMON_FIELDS = [
    ("full_name", "Owner / manager name", "text", True),
    ("phone", "Phone number", "phone", True),
    ("email", "Email", "email", True),
    ("business_name", "Business / service name", "text", True),
    ("address", "Address", "text", True),
    ("city", "City", "text", True),
    ("area", "Area", "text", True),
    ("latitude", "Latitude", "latitude", True),
    ("longitude", "Longitude", "longitude", True),
    ("contact_number", "Business contact number", "phone", True),
    ("pincode", "PIN code", "text", False),
]

HOTEL_AMENITIES = [
    "wifi",
    "air_conditioning",
    "television",
    "hot_water",
    "parking",
    "restaurant",
    "power_backup",
    "lift",
    "cctv",
    "laundry",
    "family_rooms",
    "other",
]
HOTEL_ROOM_TYPES = ["standard", "deluxe", "family", "dormitory", "custom"]
HOTEL_BED_TYPES = ["single", "twin", "double", "queen", "king", "bunk", "other"]
HOTEL_PROPERTY_TYPES = ["hotel", "lodge", "guest_house", "hostel", "homestay", "other"]
PARKING_FACILITY_TYPES = ["OPEN_AIR", "COVERED", "MULTI_LEVEL", "PRIVATE_LOT", "OTHER"]
PARKING_VEHICLE_CATEGORIES = ["two_wheeler", "car", "auto_rickshaw", "bus", "other"]
PARKING_PRICING_MODELS = ["hourly", "fixed_duration", "daily", "other"]
BUS_SERVICE_CATEGORIES = [
    "local_shuttle",
    "kumbh_shuttle",
    "intercity",
    "private_bus",
    "tourist_bus",
    "contract_group",
]
GUIDE_SPECIALIZATIONS = [
    "pilgrimage",
    "nashik_sightseeing",
    "trimbakeshwar_area",
    "cultural_history",
    "family_friendly",
    "group_tours",
    "senior_friendly",
    "walking_tours",
]
GUIDE_SERVICE_LOCATIONS = ["nashik", "trimbakeshwar", "other"]
GUIDE_LANGUAGES = ["en-IN", "hi-IN", "mr-IN", "other"]
GUIDE_SERVICE_CATEGORIES = [
    "pilgrimage",
    "local_sightseeing",
    "cultural_history",
    "walking_tour",
    "customized",
]
GUIDE_TOUR_TYPES = ["private", "group", "walking", "customized"]
GUIDE_PRICING_UNITS = ["per_hour", "per_tour", "per_person", "per_group", "custom_quote"]
RESTAURANT_CUISINES = [
    "indian",
    "north_indian",
    "south_indian",
    "maharashtrian",
    "gujarati",
    "rajasthani",
    "chinese",
    "fast_food",
    "snacks",
    "beverages",
    "street_food",
    "bakery",
    "cafe",
    "other",
]
MEDIA_CATEGORIES = {
    "HOTEL": ["exterior", "room", "bathroom", "reception", "amenity", "other"],
    "RESTAURANT": ["exterior", "dining_area", "food", "kitchen", "other"],
    "PARKING": ["entrance", "parking_area", "covered_spaces", "signage", "other"],
}

ROLE_DATA = {
    "HOTEL": (
        "Hotel / stay",
        "hotel",
        [
            ("property_type", "Property type"),
            ("room_types", "Room types offered"),
            ("room_count", "Room count"),
            ("amenities", "Property amenities"),
            ("check_in", "Check-in time"),
            ("check_out", "Check-out time"),
            ("description", "Property description"),
        ],
        ["identity", "property_business", "address"],
        ["Property", "Rooms", "Availability", "Bookings"],
    ),
    "RESTAURANT": (
        "Restaurant",
        "restaurant",
        [
            ("cuisine", "Cuisine"),
            ("menu_summary", "Menu overview"),
            ("opening_hours", "Operating hours"),
            ("seating_capacity", "Seating capacity"),
            ("description", "Restaurant description"),
        ],
        ["identity", "business_profile", "address"],
        ["Restaurant profile", "Menu", "Operating hours", "Bookings"],
    ),
    "AUTO_RICKSHAW": (
        "Auto rickshaw",
        "transport",
        [
            ("driver_name", "Driver name"),
            ("vehicle_number", "Vehicle number"),
            ("license_number", "Driving licence number"),
            ("service_area", "Service area"),
        ],
        ["identity", "driving_license", "vehicle_registration", "permit", "insurance"],
        ["Vehicle", "Availability", "Ride requests"],
    ),
    "CAB": (
        "Cab",
        "transport",
        [
            ("driver_name", "Driver name"),
            ("vehicle_number", "Vehicle number"),
            ("vehicle_model", "Vehicle model"),
            ("license_number", "Driving licence number"),
            ("service_area", "Service area"),
        ],
        ["identity", "driving_license", "vehicle_registration", "permit", "insurance"],
        ["Vehicle", "Availability", "Ride requests"],
    ),
    "PARKING": (
        "Parking Facility",
        "parking",
        [
            ("capacity", "Approximate total spaces", "text", False),
            ("vehicle_types", "Vehicle types"),
            ("two_wheeler_capacity", "Two-wheeler spaces", "text", False),
            ("car_capacity", "Car spaces", "text", False),
            ("auto_rickshaw_capacity", "Auto rickshaw spaces", "text", False),
            ("bus_capacity", "Bus spaces", "text", False),
            ("other_capacity", "Other vehicle spaces", "text", False),
            ("two_wheeler_rate_model", "Two-wheeler pricing model", "select", False),
            ("two_wheeler_rate_amount", "Two-wheeler published rate in rupees", "text", False),
            ("two_wheeler_rate_duration", "Two-wheeler fixed duration in minutes", "text", False),
            ("two_wheeler_rate_description", "Two-wheeler custom rate description", "text", False),
            ("car_rate_model", "Car pricing model", "select", False),
            ("car_rate_amount", "Car published rate in rupees", "text", False),
            ("car_rate_duration", "Car fixed duration in minutes", "text", False),
            ("car_rate_description", "Car custom rate description", "text", False),
            ("auto_rickshaw_rate_model", "Auto rickshaw pricing model", "select", False),
            ("auto_rickshaw_rate_amount", "Auto rickshaw published rate in rupees", "text", False),
            ("auto_rickshaw_rate_duration", "Auto rickshaw fixed duration in minutes", "text", False),
            ("auto_rickshaw_rate_description", "Auto rickshaw custom rate description", "text", False),
            ("bus_rate_model", "Bus pricing model", "select", False),
            ("bus_rate_amount", "Bus published rate in rupees", "text", False),
            ("bus_rate_duration", "Bus fixed duration in minutes", "text", False),
            ("bus_rate_description", "Bus custom rate description", "text", False),
            ("other_rate_model", "Other vehicle pricing model", "select", False),
            ("other_rate_amount", "Other vehicle published rate in rupees", "text", False),
            ("other_rate_duration", "Other vehicle fixed duration in minutes", "text", False),
            ("other_rate_description", "Other vehicle custom rate description", "text", False),
            ("opening_hours", "Opening hours", "text", False),
            ("pricing", "Pricing description", "text", False),
            ("facility_type", "Facility type"),
            ("description", "Facility description", "multiline", False),
            ("facility_photos", "Facility photos", "gallery", False),
        ],
        ["identity", "property_proof"],
        ["Facility profile", "Capacity", "Pricing", "Availability", "Reservations"],
    ),
    "BUS": (
        "Bus / transport operator",
        "transport",
        [
            ("operator_name", "Operator / business name"),
            ("service_categories", "Transport services offered", "multiselect"),
            ("operating_regions", "Operating regions"),
            ("description", "Operator description", "multiline", False),
            ("business_registration_reference", "Business registration reference", "text", False),
            ("support_contact", "Support contact number", "phone", False),
        ],
        ["identity", "business_registration", "vehicle_registration", "permit", "insurance"],
        ["Vehicle", "Routes", "Schedules"],
    ),
    "TOUR_GUIDE": (
        "Tourist Guide / Local Guide",
        "local_service",
        [
            ("guide_name", "Professional guide name (if different)", "text", False),
            ("introduction", "Short introduction", "multiline", True),
            ("biography", "Detailed biography", "multiline", False),
            ("operating_area", "Primary operating area"),
            ("service_locations", "Nashik / Trimbakeshwar service locations", "multiselect"),
            ("languages", "Languages spoken", "multiselect"),
            ("years_experience", "Years of guiding experience", "text", False),
            ("specializations", "Guide specializations", "multiselect"),
            ("service_categories", "Available service categories", "multiselect"),
        ],
        ["identity", "guide_credentials", "business_registration"],
        ["Guide profile", "Tour experiences", "Availability", "Inquiries"],
    ),
    "OTHER": (
        "Other service",
        "local_service",
        [
            ("service_type", "Service type"),
            ("description", "Description"),
            ("service_area", "Service area"),
        ],
        ["identity", "business_registration"],
        ["Services", "Requests"],
    ),
}

ROLE_FIELD_SETTINGS = {
    "HOTEL": {
        "property_type": {"kind": "select", "options": HOTEL_PROPERTY_TYPES},
        "room_types": {"kind": "multiselect", "options": HOTEL_ROOM_TYPES},
        "amenities": {"kind": "multiselect", "options": HOTEL_AMENITIES},
        "description": {"kind": "multiline", "required": False},
    },
    "RESTAURANT": {
        "cuisine": {"kind": "multiselect", "options": RESTAURANT_CUISINES},
        "menu_summary": {"kind": "multiline"},
        "description": {"kind": "multiline", "required": False},
    },
    "PARKING": {
        "facility_type": {"kind": "select", "options": PARKING_FACILITY_TYPES},
        "vehicle_types": {"kind": "multiselect", "options": PARKING_VEHICLE_CATEGORIES},
        "description": {"kind": "multiline", "required": False},
        "facility_photos": {"kind": "gallery", "required": False},
    },
    "BUS": {
        "service_categories": {"kind": "multiselect", "options": BUS_SERVICE_CATEGORIES},
        "description": {"kind": "multiline", "required": False},
        "business_registration_reference": {"required": False},
        "support_contact": {"kind": "phone", "required": False},
    },
    "TOUR_GUIDE": {
        "service_locations": {"kind": "multiselect", "options": GUIDE_SERVICE_LOCATIONS},
        "languages": {"kind": "multiselect", "options": GUIDE_LANGUAGES},
        "specializations": {"kind": "multiselect", "options": GUIDE_SPECIALIZATIONS},
        "service_categories": {"kind": "multiselect", "options": GUIDE_SERVICE_CATEGORIES},
        "guide_name": {"required": False},
        "biography": {"kind": "multiline", "required": False},
        "years_experience": {"required": False},
    },
}
for _category in PARKING_VEHICLE_CATEGORIES:
    ROLE_FIELD_SETTINGS["PARKING"][f"{_category}_rate_model"] = {
        "kind": "select",
        "options": PARKING_PRICING_MODELS,
    }


def field_definition(definition, role=None):
    key, label, *extra = definition
    kind = extra[0] if extra and isinstance(extra[0], str) else "text"
    required = extra[1] if len(extra) > 1 and isinstance(extra[1], bool) else True
    options = extra[2] if len(extra) > 2 else []
    role_settings = ROLE_FIELD_SETTINGS.get(role, {}).get(key, {})
    kind = role_settings.get("kind", kind)
    required = role_settings.get("required", required)
    options = role_settings.get("options", options)
    return {
        "key": key,
        "label": label,
        "required": required,
        "kind": kind,
        **({"options": options} if options else {}),
    }


def catalog():
    return [
        {
            "type": key,
            "label": label,
            "category": category,
            "fields": [field_definition(item, key) for item in fields],
            "documents": [
                {
                    "key": doc,
                    "label": doc.replace("_", " ").title(),
                    "required": key not in {"BUS", "TOUR_GUIDE"} or doc == "identity",
                    "mime_types": ["application/pdf"],
                }
                for doc in docs
            ],
            "features": features,
            "capabilities": {
                "orders": key == "RESTAURANT",
                "earnings": False,
                "bookings": key == "HOTEL",
            },
            "media_categories": MEDIA_CATEGORIES.get(key, []),
            "settings": {
                "amenities": HOTEL_AMENITIES if key == "HOTEL" else [],
                "room_types": HOTEL_ROOM_TYPES if key == "HOTEL" else [],
                "bed_types": HOTEL_BED_TYPES if key == "HOTEL" else [],
                "property_types": HOTEL_PROPERTY_TYPES if key == "HOTEL" else [],
                "cuisines": RESTAURANT_CUISINES if key == "RESTAURANT" else [],
                "facility_types": PARKING_FACILITY_TYPES if key == "PARKING" else [],
                "vehicle_categories": PARKING_VEHICLE_CATEGORIES if key == "PARKING" else [],
                "pricing_models": PARKING_PRICING_MODELS if key == "PARKING" else [],
                "bus_service_categories": BUS_SERVICE_CATEGORIES if key == "BUS" else [],
                "guide_specializations": GUIDE_SPECIALIZATIONS if key == "TOUR_GUIDE" else [],
                "guide_service_locations": GUIDE_SERVICE_LOCATIONS if key == "TOUR_GUIDE" else [],
                "guide_languages": GUIDE_LANGUAGES if key == "TOUR_GUIDE" else [],
                "guide_service_categories": GUIDE_SERVICE_CATEGORIES if key == "TOUR_GUIDE" else [],
                "guide_tour_types": GUIDE_TOUR_TYPES if key == "TOUR_GUIDE" else [],
                "guide_pricing_units": GUIDE_PRICING_UNITS if key == "TOUR_GUIDE" else [],
                "restaurant_food_types": ["vegetarian", "vegan", "non_vegetarian", "mixed"]
                if key == "RESTAURANT"
                else [],
                "menu_food_types": ["VEG", "NON_VEG", "EGG", "OTHER"]
                if key == "RESTAURANT"
                else [],
            },
        }
        for key, (label, category, fields, docs, features) in ROLE_DATA.items()
    ]
