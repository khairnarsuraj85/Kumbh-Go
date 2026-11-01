from datetime import timedelta
import io
import pytest
from pypdf import PdfWriter
from app.extensions import db
from app.models import User, Booking
from app.models.entities import utc_now
from app.models.partners import PartnerSubscription, JourneyPlan, PartnerProfile
from app.services.partner_catalog import COMMON_FIELDS, ROLE_DATA, field_definition
from app.services.monitoring import sanitize_event
from test_security_integrations import register, headers


def setup(client, role="HOTEL", phone="+919123450001"):
    account = register(client, phone, account_type="business_owner")
    h = headers(account)
    common = {k: "Example" for k, *_ in COMMON_FIELDS}
    common.update(
        latitude=20,
        longitude=73,
        phone=phone,
        contact_number=phone,
        email="example@test.invalid",
    )
    details = {}
    for definition in ROLE_DATA[role][2]:
        spec = field_definition(definition, role)
        options = spec.get("options", [])
        details[spec["key"]] = (
            []
            if spec["kind"] == "gallery"
            else "+919123456789"
            if spec["kind"] == "phone"
            else
            [options[0]]
            if options and spec["kind"] == "multiselect"
            else options[0]
            if options
            else "Example"
        )
    if role == "TOUR_GUIDE":
        details["years_experience"] = "0"
    if role == "PARKING":
        from app.services.partner_catalog import PARKING_VEHICLE_CATEGORIES
        for category in PARKING_VEHICLE_CATEGORIES:
            details[f"{category}_capacity"] = "5"
            details[f"{category}_rate_model"] = "hourly"
            details[f"{category}_rate_amount"] = "20"
            details[f"{category}_rate_duration"] = "60"
        for category in details.get("vehicle_types", []):
            details[f"{category}_capacity"] = "5"
    r = client.put(
        "/api/v1/partners/me",
        headers=h,
        json={"partner_type": role, "common": common, "details": details},
    )
    assert r.status_code == 200, r.json
    return h, r.json["data"]


def documents(client, h, role):
    for doc in ROLE_DATA[role][3]:
        file = io.BytesIO()
        writer = PdfWriter()
        writer.add_blank_page(width=200, height=200)
        writer.write(file)
        file.seek(0)
        uploaded = client.post(
            "/api/v1/uploads",
            headers=h,
            data={"purpose": "business_document", "file": (file, "verification.pdf")},
        )
        assert uploaded.status_code == 201, uploaded.json
        attached = client.put(
            "/api/v1/partners/me/documents/" + doc,
            headers=h,
            json={"upload_id": uploaded.json["data"]["id"]},
        )
        assert attached.status_code == 200, attached.json


def admin(client):
    account = register(client, "+919123450009")
    User.query.filter_by(id=account["user"]["id"]).one().role = "admin"
    db.session.commit()
    return headers(account)


@pytest.mark.parametrize("role", list(ROLE_DATA))
def test_all_roles_require_documents_then_receive_one_trial(client, role):
    h, profile = setup(client, role)
    assert client.get("/api/v1/partners/me/dashboard", headers=h).status_code == 403
    assert client.post("/api/v1/partners/me/submit", headers=h).status_code == 400
    documents(client, h, role)
    submitted = client.post("/api/v1/partners/me/submit", headers=h)
    assert submitted.json["data"]["verification_status"] == "PENDING"
    assert submitted.json["data"]["access"]["subscription"]["status"] == "NOT_STARTED"
    assert (
        client.put(
            "/api/v1/partners/me", headers=h, json={"partner_type": role}
        ).status_code
        == 409
    )
    a = admin(client)
    path = "/api/v1/admin/partners/" + profile["id"] + "/verification"
    approved = client.post(path, headers=a, json={"status": "APPROVED"})
    assert approved.status_code == 200, approved.json
    assert approved.json["data"]["access"]["allowed"]
    sub = PartnerSubscription.query.one()
    first_expiry = sub.valid_until
    assert (sub.valid_until - sub.trial_started_at).days == 10
    assert client.get("/api/v1/partners/me/dashboard", headers=h).status_code == 200
    assert client.post(path, headers=h, json={"status": "APPROVED"}).status_code == 403
    assert (
        client.post(
            path,
            headers=a,
            json={"status": "SUSPENDED", "note": "Please contact support"},
        ).status_code
        == 200
    )
    assert client.get("/api/v1/partners/me/dashboard", headers=h).status_code == 403
    assert client.post(path, headers=a, json={"status": "APPROVED"}).status_code == 200
    assert sub.valid_until == first_expiry
    sub.valid_until = utc_now() - timedelta(seconds=1)
    db.session.commit()
    expired = client.get("/api/v1/partners/me", headers=h).json["data"]
    assert expired["access"]["subscription"]["status"] == "EXPIRED"
    assert not expired["access"]["allowed"]
    bid = submitted.json["data"]["business_id"]
    assert (
        client.get(f"/api/v1/businesses/{bid}/bookings", headers=h).status_code == 403
    )
    assert (
        client.post(f"/api/v1/admin/businesses/{bid}/approve", headers=a).status_code
        == 409
    )


def test_documents_cannot_be_stolen_or_self_approved(client):
    h, profile = setup(client)
    other = headers(register(client, "+919123450002", account_type="business_owner"))
    from app.models.security import Upload

    upload = Upload(
        owner_id=User.query.filter_by(phone="+919123450002").one().id,
        storage_key="test.pdf",
        mime_type="application/pdf",
        size=50,
        purpose="business_document",
        is_public=False,
    )
    db.session.add(upload)
    db.session.commit()
    assert (
        client.put(
            "/api/v1/partners/me/documents/identity",
            headers=h,
            json={"upload_id": upload.id},
        ).status_code
        == 403
    )
    assert (
        client.put(
            "/api/v1/partners/me", headers=h, json={"verification_status": "APPROVED"}
        ).status_code
        == 400
    )
    assert client.get("/api/v1/admin/partners", headers=other).status_code == 403
    assert client.get("/api/v1/uploads/" + upload.id, headers=h).status_code == 403


def test_parking_onboarding_validates_selected_category_capacity_and_rate(client):
    h, profile = setup(client, "PARKING", "+919123450018")
    catalog = client.get("/api/v1/partners/catalog").json["data"]
    parking = next(role for role in catalog["roles"] if role["type"] == "PARKING")
    assert parking["label"] == "Parking Facility"
    assert "car" in parking["settings"]["vehicle_categories"]
    assert "entrance" in parking["media_categories"]

    details = dict(profile["details"])
    details.update(
        vehicle_types=["car"],
        car_capacity="0",
        car_rate_model="hourly",
        car_rate_amount="25",
    )
    saved = client.put(
        "/api/v1/partners/me",
        headers=h,
        json={"partner_type": "PARKING", "common": profile["common"], "details": details},
    )
    assert saved.status_code == 200, saved.json
    submitted = client.post("/api/v1/partners/me/submit", headers=h)
    assert submitted.status_code == 400


def test_journeys_are_private_drafts_and_never_book(client):
    one = headers(register(client))
    two = headers(register(client, "+919123450002"))
    result = client.post(
        "/api/v1/journeys",
        headers=one,
        json={"preferences": {"arrival": "CBS", "places": ["Ghats"]}},
    )
    assert result.status_code == 201
    path = "/api/v1/journeys/" + result.json["data"]["id"]
    assert client.get("/api/v1/journeys", headers=two).json["data"] == []
    assert client.put(path, headers=two, json={"preferences": {}}).status_code == 404
    assert client.delete(path, headers=two).status_code == 404
    assert (
        client.put(
            path, headers=one, json={"preferences": {"transport": "Cab"}}
        ).status_code
        == 200
    )
    assert Booking.query.count() == 0
    assert (
        client.post(
            "/api/v1/journeys", headers=one, json={"preferences": {"payment": "paid"}}
        ).status_code
        == 400
    )
    assert client.delete(path, headers=one).status_code == 200
    assert JourneyPlan.query.count() == 0


def test_cancellation_does_not_grant_repeated_trials(client):
    h, p = setup(client)
    documents(client, h, "HOTEL")
    client.post("/api/v1/partners/me/submit", headers=h)
    a = admin(client)
    client.post(
        "/api/v1/admin/partners/" + p["id"] + "/verification",
        headers=a,
        json={"status": "APPROVED"},
    )
    cancelled = client.post("/api/v1/partners/me/subscription/cancel", headers=h)
    assert cancelled.json["data"]["access"]["subscription"]["status"] == "CANCELLED"
    assert client.get("/api/v1/partners/me/dashboard", headers=h).status_code == 403
    assert (
        client.post(
            "/api/v1/admin/partners/" + p["id"] + "/subscription",
            headers=h,
            json={"status": "ACTIVE", "billing_reference": "test"},
        ).status_code
        == 403
    )


def test_monitoring_drops_request_body_tokens_and_document_pii():
    event = {
        "request": {"data": {"password": "secret"}},
        "user": {"email": "private"},
        "breadcrumbs": [{"message": "token"}],
        "extra": {"document": "private"},
        "exception": {
            "values": [
                {
                    "type": "private",
                    "value": "secret",
                    "stacktrace": {
                        "frames": [
                            {
                                "filename": "app.py",
                                "lineno": 3,
                                "vars": {"token": "secret"},
                            }
                        ]
                    },
                }
            ]
        },
    }
    clean = sanitize_event(event)
    assert "secret" not in str(clean) and "private" not in str(clean)
    assert clean["exception"]["values"][0]["stacktrace"]["frames"][0] == {
        "filename": "app.py",
        "lineno": 3,
    }


@pytest.mark.parametrize("bad_role", [[], {}, 5, None])
def test_partner_type_validation_is_a_client_error(client, bad_role):
    h = headers(register(client, account_type="business_owner"))
    assert (
        client.put(
            "/api/v1/partners/me", headers=h, json={"partner_type": bad_role}
        ).status_code
        == 400
    )


def test_admin_cannot_manually_activate_a_store_subscription(client):
    h, profile = setup(client)
    documents(client, h, "HOTEL")
    client.post("/api/v1/partners/me/submit", headers=h)
    a = admin(client)
    prefix = "/api/v1/admin/partners/" + profile["id"]
    client.post(prefix + "/verification", headers=a, json={"status": "APPROVED"})
    result = client.post(
        prefix + "/subscription",
        headers=a,
        json={"status": "ACTIVE", "billing_reference": "receipt-one"},
    )
    assert result.status_code == 409
    assert "app store" in str(result.json).lower()
    assert PartnerSubscription.query.one().status == "TRIAL"


def test_cab_manual_requests_and_expired_publication(client):
    h, profile = setup(client, "CAB")
    documents(client, h, "CAB")
    client.post("/api/v1/partners/me/submit", headers=h)
    a = admin(client)
    client.post(
        "/api/v1/admin/partners/" + profile["id"] + "/verification",
        headers=a,
        json={"status": "APPROVED"},
    )
    body = {"service_area": "Nashik", "available": True}
    assert (
        client.put("/api/v1/partners/me/operations", headers=h, json=body).status_code
        == 200
    )
    pilgrim = headers(register(client, "+919123450003"))
    service = "/api/v1/partner-services/" + profile["id"]
    assert client.get(service).status_code == 200
    booking = client.post(
        service + "/requests",
        headers=pilgrim,
        json={"message": "Pickup request near station"},
    )
    assert booking.status_code == 201
    profile_model = db.session.get(PartnerProfile, profile["id"])
    portfolio = client.get(
        "/api/v1/businesses/" + profile_model.business_id + "/bookings", headers=h
    )
    assert portfolio.json["data"][0]["id"] == booking.json["data"]["id"]
    subscription = PartnerSubscription.query.one()
    subscription.valid_until = utc_now() - timedelta(seconds=1)
    db.session.commit()
    assert client.get(service).status_code == 404
    assert (
        client.post(
            service + "/requests", headers=pilgrim, json={"message": "No subscription"}
        ).status_code
        == 404
    )
    assert (
        client.put("/api/v1/partners/me/operations", headers=h, json=body).status_code
        == 403
    )
