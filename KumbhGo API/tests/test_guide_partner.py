from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from test_partners_journeys import admin, documents, setup
from test_security_integrations import headers, register


def guide_tour(**overrides):
    values = {
        "title": "Old Nashik walk",
        "short_description": "A locally guided heritage walk.",
        "description": "The guide shares local history and visitor context.",
        "category": "local_sightseeing",
        "start_location": "Nashik",
        "meeting_point": "A visitor-selected public meeting point",
        "end_location": "Nashik",
        "itinerary": ["Local market", "Historic neighbourhood"],
        "duration_minutes": 120,
        "languages": ["en-IN", "hi-IN"],
        "min_group_size": 1,
        "max_group_size": 8,
        "tour_type": "walking",
        "accessibility_info": "Ask the guide about the walking surface before requesting.",
        "family_friendly": True,
        "senior_friendly": False,
        "included_services": ["Guiding"],
        "excluded_services": ["Meals"],
        "visitor_instructions": "Wear comfortable shoes.",
        "cancellation_policy": "Discuss changes with the guide.",
        "pricing_unit": "per_group",
        "price_rupees": 900,
        "is_starting_price": True,
        "additional_fees": "",
        "is_kumbh_tour": False,
        "service_start_date": None,
        "service_end_date": None,
        "walking_distance_km": 2.5,
        "status": "draft",
    }
    values.update(overrides)
    return values


def approve_guide(client, owner_headers, profile):
    documents(client, owner_headers, "TOUR_GUIDE")
    submitted = client.post("/api/v1/partners/me/submit", headers=owner_headers)
    assert submitted.status_code == 200, submitted.json
    approved = client.post(
        f"/api/v1/admin/partners/{profile['id']}/verification",
        headers=admin(client),
        json={"status": "APPROVED"},
    )
    assert approved.status_code == 200, approved.json
    return approved.json["data"]


def test_guide_catalog_optional_credentials_and_existing_roles_remain(client):
    catalog = client.get("/api/v1/partners/catalog").json["data"]
    roles = {item["type"]: item for item in catalog["roles"]}
    assert "TOUR_GUIDE" in roles
    assert {"AUTO_RICKSHAW", "CAB", "HOTEL", "RESTAURANT", "PARKING", "BUS", "OTHER"} <= set(roles)
    guide_docs = {item["key"]: item["required"] for item in roles["TOUR_GUIDE"]["documents"]}
    assert guide_docs["identity"] is True
    assert guide_docs["guide_credentials"] is False
    assert guide_docs["business_registration"] is False


def test_pending_guide_profile_and_tours_are_readable_but_locked(client):
    owner_headers, _ = setup(client, "TOUR_GUIDE", phone="+919123456711")
    documents(client, owner_headers, "TOUR_GUIDE")
    submitted = client.post("/api/v1/partners/me/submit", headers=owner_headers)
    assert submitted.status_code == 200, submitted.json
    assert submitted.json["data"]["verification_status"] == "PENDING"

    assert client.get("/api/v1/partners/me/guide/profile", headers=owner_headers).status_code == 200
    assert client.get("/api/v1/partners/me/guide/tours", headers=owner_headers).status_code == 200
    assert client.put(
        "/api/v1/partners/me/guide/profile",
        headers=owner_headers,
        json={"details": {"biography": "This change must wait for review."}},
    ).status_code == 409
    assert client.post(
        "/api/v1/partners/me/guide/tours",
        headers=owner_headers,
        json=guide_tour(),
    ).status_code == 409


def test_guide_profile_tours_public_privacy_availability_and_owned_inquiries(client):
    owner_headers, profile = setup(client, "TOUR_GUIDE", phone="+919123456701")
    profile_read = client.get("/api/v1/partners/me/guide/profile", headers=owner_headers)
    assert profile_read.status_code == 200
    assert profile_read.json["data"]["partner_type"] == "TOUR_GUIDE"
    profile_update = client.put(
        "/api/v1/partners/me/guide/profile",
        headers=owner_headers,
        json={"details": {"introduction": "A local guide for thoughtful Nashik visits."}},
    )
    assert profile_update.status_code == 200, profile_update.json
    assert profile_update.json["data"]["details"]["introduction"] == "A local guide for thoughtful Nashik visits."
    draft = client.post(
        "/api/v1/partners/me/guide/tours",
        headers=owner_headers,
        json=guide_tour(),
    )
    assert draft.status_code == 201, draft.json
    tour_id = draft.json["data"]["id"]
    assert draft.json["data"]["status"] == "draft"
    assert client.patch(
        f"/api/v1/partners/me/guide/tours/{tour_id}",
        headers=owner_headers,
        json={"status": "published"},
    ).status_code == 409

    availability = client.put(
        "/api/v1/partners/me/guide/availability",
        headers=owner_headers,
        json={
            "weekly_hours": {
                day: [["09:00", "18:00"]]
                for day in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
            },
            "unavailable_dates": [],
            "daily_tour_limit": 2,
            "max_participants": 8,
            "is_paused": False,
        },
    )
    assert availability.status_code == 200, availability.json
    assert availability.json["data"]["booking_confirmation_required"] is True
    assert client.put(
        "/api/v1/partners/me/guide/availability",
        headers=owner_headers,
        json={"weekly_hours": {"monday": [["15:00", "10:00" ]]}},
    ).status_code == 400

    other_headers, _ = setup(client, "TOUR_GUIDE", phone="+919123456702")
    assert client.patch(
        f"/api/v1/partners/me/guide/tours/{tour_id}",
        headers=other_headers,
        json={"title": "Not yours"},
    ).status_code == 404

    approved = approve_guide(client, owner_headers, profile)
    assert approved["access"]["allowed"] is True
    edited_profile = client.put(
        "/api/v1/partners/me/guide/profile",
        headers=owner_headers,
        json={"details": {"biography": "Updated public biography."}},
    )
    assert edited_profile.status_code == 200, edited_profile.json
    assert edited_profile.json["data"]["verification_status"] == "APPROVED"
    assert edited_profile.json["data"]["details"]["biography"] == "Updated public biography."
    assert client.put(
        "/api/v1/partners/me/guide/profile",
        headers=owner_headers,
        json={"details": {"contact_number": "+919123456700"}},
    ).status_code == 400
    published = client.patch(
        f"/api/v1/partners/me/guide/tours/{tour_id}",
        headers=owner_headers,
        json={"status": "published"},
    )
    assert published.status_code == 200, published.json

    public = client.get("/api/v1/guides?location=nashik&language=en-IN&category=local_sightseeing")
    assert public.status_code == 200
    assert len(public.json["data"]) == 1
    guide = public.json["data"][0]
    assert guide["verified_badge"] is True
    assert guide["tours"][0]["price_rupees"] == 900
    assert "phone" not in guide and "contact_number" not in guide and "documents" not in guide
    assert "address" not in guide and "review_note" not in guide and "business_id" not in guide
    assert client.get(f"/api/v1/guides/{profile['id']}").json["data"]["id"] == profile["id"]

    visitor = headers(register(client, "+919123456703"))
    requested_start = datetime.now(ZoneInfo("Asia/Kolkata")).replace(hour=10, minute=0, second=0, microsecond=0) + timedelta(days=3)
    inquiry_payload = {
        "tour_id": tour_id,
        "requested_start": requested_start.isoformat(),
        "participants": 3,
        "preferred_language": "en-IN",
        "message": "Please confirm this requested date.",
    }
    first = client.post(
        f"/api/v1/partner-services/{profile['id']}/requests",
        headers=visitor,
        json=inquiry_payload,
    )
    assert first.status_code == 201, first.json
    assert first.json["data"]["status"] == "pending"
    assert first.json["data"]["service_type"] == "tour_guide"
    second = client.post(
        f"/api/v1/partner-services/{profile['id']}/requests",
        headers=visitor,
        json=inquiry_payload,
    )
    assert second.status_code == 201, second.json

    first_id = first.json["data"]["id"]
    confirmation = client.post(
        f"/api/v1/businesses/{approved['business_id']}/bookings/{first_id}/status",
        headers=owner_headers,
        json={"status": "confirmed"},
    )
    assert confirmation.status_code == 200, confirmation.json
    second_id = second.json["data"]["id"]
    overlapping_confirmation = client.post(
        f"/api/v1/businesses/{approved['business_id']}/bookings/{second_id}/status",
        headers=owner_headers,
        json={"status": "confirmed"},
    )
    assert overlapping_confirmation.status_code == 409

    assert client.delete(
        f"/api/v1/partners/me/guide/tours/{tour_id}", headers=owner_headers
    ).json["data"]["archived"] is True
    assert client.get("/api/v1/guides").json["data"][0]["tours"] == []


def test_guide_tour_price_and_publication_validation(client):
    owner_headers, _ = setup(client, "TOUR_GUIDE", phone="+919123456704")
    missing_price = client.post(
        "/api/v1/partners/me/guide/tours",
        headers=owner_headers,
        json=guide_tour(price_rupees=None),
    )
    assert missing_price.status_code == 400
    invalid_group = client.post(
        "/api/v1/partners/me/guide/tours",
        headers=owner_headers,
        json=guide_tour(min_group_size=5, max_group_size=2),
    )
    assert invalid_group.status_code == 400
    quote = client.post(
        "/api/v1/partners/me/guide/tours",
        headers=owner_headers,
        json=guide_tour(pricing_unit="custom_quote", price_rupees=None, is_starting_price=False),
    )
    assert quote.status_code == 201, quote.json
    assert quote.json["data"]["price_rupees"] is None
