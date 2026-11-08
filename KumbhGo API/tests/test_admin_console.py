from app.extensions import db
from app.models import EmergencyContact, KumbhUpdate, User


def admin_headers(app, client, role="super_admin"):
    with app.app_context():
        user = User(name="Console Admin", phone="+919000000001", role=role)
        user.set_password("admin-password-12345")
        db.session.add(user)
        db.session.commit()
    login = client.post(
        "/api/v1/auth/login",
        json={"phone": "+919000000001", "password": "admin-password-12345"},
    )
    return {"Authorization": f"Bearer {login.json['data']['access_token']}"}


def test_admin_console_lists_authoritative_resources(app, client):
    headers = admin_headers(app, client)
    with app.app_context():
        db.session.add(
            KumbhUpdate(
                title="Inactive update",
                description="Admin must still see this",
                category="operations",
                source="test",
                is_active=False,
            )
        )
        db.session.add(
            EmergencyContact(
                name="Test desk", category="help", phone="100", is_active=False
            )
        )
        db.session.commit()

    for path in (
        "/api/v1/admin/users",
        "/api/v1/admin/kumbh/updates",
        "/api/v1/admin/emergency",
        "/api/v1/admin/bookings",
        "/api/v1/admin/restaurant-orders",
        "/api/v1/admin/payments",
        "/api/v1/admin/audit-events",
    ):
        result = client.get(path, headers=headers)
        assert result.status_code == 200, path
        assert "pagination" in result.json

    assert client.get("/api/v1/admin/kumbh/updates", headers=headers).json["data"][0]["title"] == "Inactive update"
    assert client.get("/api/v1/admin/emergency", headers=headers).json["data"][0]["name"] == "Test desk"


def test_admin_user_status_guards_and_audits(app, client):
    headers = admin_headers(app, client)
    with app.app_context():
        target = User(name="Visitor", phone="+919000000002", role="user")
        db.session.add(target)
        db.session.commit()
        target_id = target.id

    result = client.patch(
        f"/api/v1/admin/users/{target_id}/status",
        headers=headers,
        json={"is_active": False},
    )
    assert result.status_code == 200
    assert result.json["data"]["is_active"] is False
    events = client.get("/api/v1/admin/audit-events", headers=headers)
    assert events.json["data"][0]["action"] == "user.suspended"

    me = client.get("/api/v1/auth/me", headers=headers).json["data"]
    assert client.patch(
        f"/api/v1/admin/users/{me['id']}/status",
        headers=headers,
        json={"is_active": False},
    ).status_code == 409


def test_admin_console_requires_admin(client):
    assert client.get("/api/v1/admin/users").status_code == 401
    assert client.get("/api/v1/admin/health").status_code == 401
