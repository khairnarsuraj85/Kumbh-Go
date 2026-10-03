"""One catalog drives partner forms, document requirements and dashboard navigation."""

COMMON_FIELDS = [
    ("full_name", "Full name", "text"),
    ("phone", "Phone number", "phone"),
    ("email", "Email", "email"),
    ("business_name", "Business / service name", "text"),
    ("address", "Address", "text"),
    ("city", "City", "text"),
    ("area", "Area", "text"),
    ("latitude", "Latitude", "latitude"),
    ("longitude", "Longitude", "longitude"),
    ("contact_number", "Business contact number", "phone"),
]
ROLE_DATA = {
    "HOTEL": (
        "Hotel / stay",
        "hotel",
        [
            ("property_type", "Property type"),
            ("room_types", "Room types"),
            ("room_count", "Room count"),
            ("amenities", "Amenities"),
            ("check_in", "Check-in time"),
            ("check_out", "Check-out time"),
        ],
        ["identity", "business_registration", "property_proof"],
        ["Rooms", "Availability", "Bookings"],
    ),
    "RESTAURANT": (
        "Restaurant",
        "restaurant",
        [
            ("cuisine", "Cuisine"),
            ("menu_summary", "Menu overview"),
            ("opening_hours", "Opening hours"),
            ("seating_capacity", "Seating capacity"),
        ],
        ["identity", "business_registration", "food_license"],
        ["Menu", "Availability", "Bookings"],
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
        "Parking",
        "parking",
        [
            ("capacity", "Capacity"),
            ("vehicle_types", "Vehicle types"),
            ("opening_hours", "Opening hours"),
            ("pricing", "Pricing description"),
        ],
        ["identity", "property_proof"],
        ["Capacity", "Availability", "Bookings"],
    ),
    "BUS": (
        "Bus operator",
        "transport",
        [
            ("operator_name", "Operator name"),
            ("vehicle_number", "Vehicle number"),
            ("route", "Route"),
            ("schedule", "Schedule"),
        ],
        [
            "identity",
            "business_registration",
            "vehicle_registration",
            "permit",
            "insurance",
        ],
        ["Vehicle", "Routes", "Schedules"],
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


def catalog():
    return [
        {
            "type": key,
            "label": label,
            "category": category,
            "fields": [
                {"key": k, "label": title, "required": True, "kind": "text"}
                for k, title in fields
            ],
            "documents": [
                {
                    "key": doc,
                    "label": doc.replace("_", " ").title(),
                    "required": True,
                    "mime_types": ["application/pdf"],
                }
                for doc in docs
            ],
            "features": features,
        }
        for key, (label, category, fields, docs, features) in ROLE_DATA.items()
    ]
