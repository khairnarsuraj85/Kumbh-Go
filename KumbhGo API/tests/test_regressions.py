import pytest
from datetime import datetime, timedelta, timezone

from app.extensions import db
from app.models import User


def register_user(client, phone="+919876543210", **fields):
    return client.post(
        "/api/v1/auth/register",
        json={
            "name": "Test User",
            "phone": phone,
            "password": "test-password-12345",
            **fields,
        },
    )


def auth_headers(result):
    return {"Authorization": f"Bearer {result.json['data']['access_token']}"}


def test_multiple_users_can_register_without_optional_email(client):
    assert register_user(client).status_code == 201
    assert register_user(client, phone="+919876543211").status_code == 201


def test_duplicate_email_is_rejected(client):
    assert register_user(client, email="visitor@example.test").status_code == 201
    duplicate = register_user(
        client, phone="+919876543211", email="visitor@example.test"
    )
    assert duplicate.status_code == 409


def test_booking_round_trip_preserves_metadata(client):
    start = (datetime.now(timezone.utc) + timedelta(days=2)).replace(
        microsecond=0
    ).astimezone(timezone(timedelta(hours=5, minutes=30)))
    dates = {
        "start_time": start.isoformat(),
        "end_time": (start + timedelta(days=1)).isoformat(),
    }
    headers = auth_headers(register_user(client))
    from app.models import Parking

    parking = Parking(
        name="Test parking", address="Test", latitude=20, longitude=73, car_capacity=2
    )
    db.session.add(parking)
    db.session.commit()
    result = client.post(
        "/api/v1/bookings",
        headers=headers,
        json={
            "service_type": "parking",
            "service_id": parking.id,
            "metadata": {"guests": 2},
            **dates,
        },
    )
    assert result.status_code == 201
    booking = result.json["data"]
    assert booking["metadata"] == {"guests": 2}
    assert datetime.fromisoformat(booking["start_time"].replace("Z", "+00:00")) == start
    path = f"/api/v1/bookings/{booking['id']}"
    assert client.get(path, headers=headers).json["data"]["metadata"] == {"guests": 2}
    assert (
        client.get("/api/v1/bookings", headers=headers).json["pagination"]["total"] == 1
    )
    cancelled = client.post(f"{path}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json["data"]["status"] == "cancelled"


@pytest.mark.parametrize(
    "dates",
    [
        {"start_time": "not-a-date"},
        {"start_time": 123},
        {"start_time": "2026-10-03"},
        {"start_time": "2026-10-03T12:00:00"},
        {"start_time": "2026-10-04T00:00:00Z", "end_time": "2026-10-03T00:00:00Z"},
    ],
)
def test_invalid_booking_dates_return_validation_error(client, dates):
    headers = auth_headers(register_user(client))
    result = client.post(
        "/api/v1/bookings",
        headers=headers,
        json={
            "service_type": "hotel",
            "service_id": "test-service",
            **dates,
        },
    )
    assert result.status_code == 400
    assert result.json["error"]["code"] == "VALIDATION_ERROR"
    assert (
        client.get("/api/v1/bookings", headers=headers).json["pagination"]["total"] == 0
    )


def test_deactivated_user_cannot_log_in_or_reuse_access_token(client):
    headers = auth_headers(register_user(client))
    assert client.delete("/api/v1/users/me", headers=headers).status_code == 200
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    assert (
        client.post(
            "/api/v1/auth/login",
            json={
                "phone": "+919876543210",
                "password": "test-password-12345",
            },
        ).status_code
        == 401
    )


def test_admin_authorization_uses_current_role(client, app):
    registered = register_user(client)
    user_id = registered.json["data"]["user"]["id"]
    owner_headers = auth_headers(
        register_user(client, phone="+919876543211", account_type="business_owner")
    )
    business = client.post(
        "/api/v1/businesses",
        headers=owner_headers,
        json={
            "business_name": "Test Business",
            "owner_name": "Test Owner",
            "phone": "+919876543211",
            "category": "restaurant",
            "address": "Test address",
            "latitude": 20.0,
            "longitude": 73.8,
        },
    )
    assert business.status_code == 201
    business_path = f"/api/v1/businesses/{business.json['data']['id']}"
    with app.app_context():
        user = db.session.get(User, user_id)
        user.role = "admin"
        db.session.commit()
    login = client.post(
        "/api/v1/auth/login",
        json={
            "phone": "+919876543210",
            "password": "test-password-12345",
        },
    )
    headers = auth_headers(login)
    assert client.get("/api/v1/admin/dashboard", headers=headers).status_code == 200
    assert client.get(business_path, headers=headers).status_code == 200
    with app.app_context():
        db.session.get(User, user_id).role = "user"
        db.session.commit()
    assert client.get("/api/v1/admin/dashboard", headers=headers).status_code == 403
    assert client.get(business_path, headers=headers).status_code == 403
    assert (
        client.patch(
            business_path, headers=headers, json={"description": "Denied"}
        ).status_code
        == 403
    )
