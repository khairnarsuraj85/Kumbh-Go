import io
from datetime import timedelta
from unittest.mock import Mock
import pytest
from PIL import Image
from pypdf import PdfWriter
from werkzeug.exceptions import ServiceUnavailable
from app import create_app
from app.config import TestingConfig
from app.extensions import db
from app.models import Business, User, Parking
from app.models.entities import utc_now
from app.models.security import OtpChallenge, AuthSession, Upload
from app.models.partners import PartnerProfile
from app.services import providers

PASSWORD = "testing-passphrase-2026"


def register(client, phone="+919111111111", **extra):
    r = client.post(
        "/api/v1/auth/register",
        json={"name": "Test", "phone": phone, "password": PASSWORD, **extra},
    )
    assert r.status_code == 201, r.json
    return r.json["data"]


def headers(data, refresh=False):
    return {
        "Authorization": "Bearer "
        + data["refresh_token" if refresh else "access_token"]
    }


def test_rotating_refresh_and_replay_revokes_session(client):
    original = register(client)
    rotated = client.post("/api/v1/auth/refresh", headers=headers(original, True))
    assert rotated.status_code == 200
    assert rotated.json["data"]["refresh_token"] != original["refresh_token"]
    assert (
        client.post("/api/v1/auth/refresh", headers=headers(original, True)).status_code
        == 401
    )
    assert (
        client.get("/api/v1/auth/me", headers=headers(rotated.json["data"])).status_code
        == 401
    )
    assert AuthSession.query.one().revoked


def test_logout_revokes_access_and_refresh(client):
    data = register(client)
    assert client.post("/api/v1/auth/logout", headers=headers(data)).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers(data)).status_code == 401
    assert (
        client.post("/api/v1/auth/refresh", headers=headers(data, True)).status_code
        == 401
    )


def test_web_cookie_is_httponly_and_refresh_requires_csrf(client):
    r = client.post(
        "/api/v1/auth/register",
        headers={"X-Client-Platform": "web"},
        json={"name": "Web", "phone": "+919111111111", "password": PASSWORD},
    )
    assert r.status_code == 201
    assert "refresh_token" not in r.json["data"]
    assert any(
        "refresh_token_cookie" in c and "HttpOnly" in c
        for c in r.headers.getlist("Set-Cookie")
    )
    assert (
        client.post(
            "/api/v1/auth/refresh", headers={"X-Client-Platform": "web"}
        ).status_code
        == 401
    )
    csrf = client.get_cookie("csrf_refresh_token").value
    assert (
        client.post(
            "/api/v1/auth/refresh",
            headers={"X-Client-Platform": "web", "X-CSRF-TOKEN": csrf},
        ).status_code
        == 200
    )


def test_cookie_refresh_cannot_expose_token_by_claiming_native_platform(client):
    client.post(
        "/api/v1/auth/register",
        headers={"X-Client-Platform": "web"},
        json={"name": "Web", "phone": "+919111111111", "password": PASSWORD},
    )
    csrf = client.get_cookie("csrf_refresh_token").value
    renewed = client.post(
        "/api/v1/auth/refresh",
        headers={
            "X-Client-Platform": "android",
            "X-CSRF-TOKEN": csrf,
        },
    )
    assert renewed.status_code == 200
    assert "refresh_token" not in renewed.json["data"]
    assert any("HttpOnly" in cookie for cookie in renewed.headers.getlist("Set-Cookie"))


@pytest.mark.parametrize(
    "extra",
    [
        {"password": "short"},
        {"phone": "invalid"},
        {"account_type": "admin"},
        {"email": "not-email"},
    ],
)
def test_registration_validation(client, extra):
    r = client.post(
        "/api/v1/auth/register",
        json={"name": "Test", "phone": "+919111111111", "password": PASSWORD, **extra},
    )
    assert r.status_code == 400
    assert User.query.count() == 0


def challenge(client, app):
    app.config.update(OTP_ENABLED=True, OTP_PROVIDER="mock")
    register(client)
    r = client.post("/api/v1/auth/otp/send", json={"phone": "+919111111111"})
    assert r.status_code == 200
    assert "code" not in r.json["data"]
    return {
        "phone": "+919111111111",
        "challenge_id": r.json["data"]["challenge_id"],
        "code": app.config["OTP_MOCK_CODE"],
    }


def test_otp_single_use(client, app):
    body = challenge(client, app)
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 200
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 401


def test_otp_expiration_and_attempt_limit(client, app):
    body = challenge(client, app)
    for _ in range(5):
        assert (
            client.post(
                "/api/v1/auth/otp/verify", json={**body, "code": "999999"}
            ).status_code
            == 401
        )
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 401
    record = OtpChallenge.query.one()
    record.attempts = 0
    record.expires_at = utc_now() - timedelta(seconds=1)
    db.session.commit()
    assert client.post("/api/v1/auth/otp/verify", json=body).status_code == 401


def test_production_rejects_development_configuration():
    class Unsafe(TestingConfig):
        APP_ENV = "production"

    with pytest.raises(RuntimeError, match="Unsafe production configuration"):
        create_app(Unsafe)


@pytest.mark.parametrize("key", ["SECRET_KEY", "JWT_SECRET_KEY"])
def test_production_rejects_env_example_placeholders(key):
    import secrets
    from app.config import validate_production

    config = {
        "APP_ENV": "production",
        "SECRET_KEY": secrets.token_urlsafe(48),
        "JWT_SECRET_KEY": secrets.token_urlsafe(48),
        "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://localhost/example",
        "RATELIMIT_STORAGE_URI": "redis://localhost",
        "CORS_ORIGINS": "https://app.example.test",
        "OTP_PROVIDER": "disabled",
        "OTP_ENABLED": False,
        "STORAGE_PROVIDER": "gcs",
        "GOOGLE_CLOUD_STORAGE_BUCKET": "kumbhgo-private-uploads",
    }
    validate_production(config)
    config[key] = "replace-with-at-least-32-random-characters"
    with pytest.raises(RuntimeError, match=key):
        validate_production(config)


def test_production_accepts_gcs_and_requires_a_bucket():
    import secrets
    from app.config import validate_production

    config = {
        "APP_ENV": "production",
        "SECRET_KEY": secrets.token_urlsafe(48),
        "JWT_SECRET_KEY": secrets.token_urlsafe(48),
        "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://localhost/example",
        "RATELIMIT_STORAGE_URI": "redis://localhost",
        "CORS_ORIGINS": "https://app.example.test",
        "OTP_PROVIDER": "disabled",
        "OTP_ENABLED": False,
        "STORAGE_PROVIDER": "gcs",
        "GOOGLE_CLOUD_STORAGE_BUCKET": "kumbhgo-private-uploads",
    }
    validate_production(config)
    config["GOOGLE_CLOUD_STORAGE_BUCKET"] = ""
    with pytest.raises(RuntimeError, match="Google Cloud Storage bucket"):
        validate_production(config)


def test_rate_limit_is_effective():
    class Limited(TestingConfig):
        RATELIMIT_ENABLED = True
        RATELIMIT_STORAGE_URI = "memory://"

    app = create_app(Limited)
    with app.app_context():
        db.create_all()
        client = app.test_client()
        codes = [
            client.post(
                "/api/v1/auth/login",
                json={"phone": "+919111111111", "password": PASSWORD},
            ).status_code
            for _ in range(11)
        ]
        assert codes[-1] == 429
        db.drop_all()


def test_upload_image_persists_and_strips_metadata(client, app, tmp_path):
    app.config["UPLOAD_DIRECTORY"] = str(tmp_path)
    data = register(client)
    content = io.BytesIO()
    Image.new("RGB", (8, 8), "red").save(content, format="PNG")
    result = client.post(
        "/api/v1/uploads",
        headers=headers(data),
        data={
            "file": (io.BytesIO(content.getvalue()), "photo.png", "image/png"),
            "purpose": "photo",
        },
    )
    assert result.status_code == 201, result.json
    row = Upload.query.one()
    assert (tmp_path / row.storage_key).exists()
    retrieved = client.get(result.json["data"]["url"])
    assert retrieved.status_code == 200
    assert retrieved.mimetype == "image/jpeg"
    assert Image.open(io.BytesIO(retrieved.data)).size == (8, 8)


def test_uploaded_photo_deletion_only_removes_unreferenced_owned_photos(
    client, app, tmp_path
):
    app.config["UPLOAD_DIRECTORY"] = str(tmp_path)
    owner = register(client, "+919111111121", account_type="business_owner")
    other = register(client, "+919111111122")
    content = io.BytesIO()
    Image.new("RGB", (8, 8), "blue").save(content, format="PNG")
    uploaded = client.post(
        "/api/v1/uploads",
        headers=headers(owner),
        data={
            "file": (io.BytesIO(content.getvalue()), "photo.png", "image/png"),
            "purpose": "photo",
        },
    )
    assert uploaded.status_code == 201, uploaded.json
    upload_id = uploaded.json["data"]["id"]
    stored_path = tmp_path / Upload.query.one().storage_key
    assert (
        client.delete(
            f"/api/v1/uploads/{upload_id}", headers=headers(other)
        ).status_code
        == 403
    )

    profile = PartnerProfile(
        user_id=owner["user"]["id"],
        partner_type="HOTEL",
        common={"profile_photo": upload_id},
        details={},
    )
    db.session.add(profile)
    db.session.commit()
    assert (
        client.delete(
            f"/api/v1/uploads/{upload_id}", headers=headers(owner)
        ).status_code
        == 409
    )
    assert stored_path.exists()

    profile.common = {}
    profile.details = {"facility_photos": [f"entrance::/api/v1/uploads/{upload_id}"]}
    db.session.commit()
    assert (
        client.delete(
            f"/api/v1/uploads/{upload_id}", headers=headers(owner)
        ).status_code
        == 409
    )
    profile.details = {}
    db.session.commit()
    business = Business(
        owner_id=owner["user"]["id"],
        business_name="Parking facility",
        owner_name="Parking operator",
        phone=owner["user"]["phone"],
        category="parking",
        address="Nashik",
        latitude=20,
        longitude=73,
        status="approved",
    )
    db.session.add(business)
    db.session.flush()
    parking = Parking(
        business_id=business.id,
        name="Parking facility",
        address="Nashik",
        latitude=20,
        longitude=73,
        photos=[
            {
                "url": f"/api/v1/uploads/{upload_id}",
                "category": "entrance",
                "position": 0,
            }
        ],
    )
    db.session.add(parking)
    db.session.commit()
    assert (
        client.delete(
            f"/api/v1/uploads/{upload_id}", headers=headers(owner)
        ).status_code
        == 409
    )
    parking.photos = []
    db.session.commit()
    assert (
        client.delete(
            f"/api/v1/uploads/{upload_id}", headers=headers(owner)
        ).status_code
        == 200
    )
    assert Upload.query.count() == 0
    assert not stored_path.exists()


def test_private_documents_require_owner(client, app, tmp_path):
    app.config["UPLOAD_DIRECTORY"] = str(tmp_path)
    owner, other = register(client), register(client, "+919111111112")
    writer, content = PdfWriter(), io.BytesIO()
    writer.add_blank_page(width=100, height=100)
    writer.write(content)
    uploaded = client.post(
        "/api/v1/uploads",
        headers=headers(owner),
        data={
            "file": (io.BytesIO(content.getvalue()), "proof.pdf", "application/pdf"),
            "purpose": "business_document",
        },
    )
    assert uploaded.status_code == 201
    url = uploaded.json["data"]["url"]
    assert client.get(url).status_code == 401
    assert client.get(url, headers=headers(other)).status_code == 403
    assert client.get(url, headers=headers(owner)).status_code == 200


@pytest.mark.parametrize(
    "filename,mime,content",
    [
        ("fake.jpg", "image/jpeg", b"not an image"),
        ("bad.svg", "image/svg+xml", b"<svg/>"),
        ("bad.pdf", "application/pdf", b"%PDF-/JavaScript"),
    ],
)
def test_upload_rejects_disguised_files(client, filename, mime, content):
    data = register(client)
    r = client.post(
        "/api/v1/uploads",
        headers=headers(data),
        data={
            "file": (io.BytesIO(content), filename, mime),
            "purpose": "business_document" if filename.endswith(".pdf") else "photo",
        },
    )
    assert r.status_code == 400
    assert Upload.query.count() == 0


def test_upload_size_limit(client, app):
    data = register(client)
    app.config["UPLOAD_MAX_BYTES"] = 10
    r = client.post(
        "/api/v1/uploads",
        headers=headers(data),
        data={"file": (io.BytesIO(b"x" * 11), "image.jpg", "image/jpeg")},
    )
    assert r.status_code == 413


def test_twilio_contract_and_timeout(app, monkeypatch):
    app.config.update(
        TWILIO_ACCOUNT_SID="test-account",
        TWILIO_AUTH_TOKEN="test-only",
        TWILIO_VERIFY_SERVICE_SID="test-service",
    )
    post = Mock(return_value=Mock(json=lambda: {"status": "approved"}))
    monkeypatch.setattr(providers.requests, "post", post)
    assert providers.twilio("VerificationCheck", "+919111111111", "123456")
    assert post.call_args.kwargs["timeout"] == 10
    assert post.call_args.kwargs["data"]["Code"] == "123456"


def test_gcs_storage_adapter_uses_private_bucket_and_no_overwrite(app, monkeypatch):
    app.config.update(
        STORAGE_PROVIDER=" GCS ",
        GOOGLE_CLOUD_STORAGE_BUCKET="kumbhgo-private-uploads",
    )
    blob = Mock()
    blob.download_as_bytes.return_value = b"image"
    bucket = Mock()
    bucket.blob.return_value = blob
    monkeypatch.setattr(providers, "gcs_bucket", lambda: bucket)

    providers.store_file("generated.jpg", b"image", "image/jpeg")
    blob.upload_from_string.assert_called_once_with(
        b"image", content_type="image/jpeg", if_generation_match=0
    )
    assert providers.read_file("generated.jpg") == b"image"
    providers.delete_file("generated.jpg")
    blob.delete.assert_called_once_with()


def test_unknown_storage_provider_fails_closed(app):
    app.config["STORAGE_PROVIDER"] = "typo"
    with pytest.raises(ServiceUnavailable, match="not configured"):
        providers.store_file("generated.jpg", b"image", "image/jpeg")


def test_routing_and_push_adapters(app, monkeypatch):
    app.config.update(
        ROUTING_URL="https://routing.example.test", EXPO_ACCESS_TOKEN="test-only"
    )
    get = Mock(
        return_value=Mock(
            json=lambda: {"routes": [{"distance": 2000, "duration": 600}]}
        )
    )
    monkeypatch.setattr(providers.requests, "get", get)
    point = {"latitude": 20, "longitude": 73}
    assert providers.route_estimate(point, point)["distance_km"] == 2
    post = Mock(
        return_value=Mock(json=lambda: {"data": {"status": "ok", "id": "ticket"}})
    )
    monkeypatch.setattr(providers.requests, "post", post)
    assert (
        providers.send_push(
            "ExponentPushToken[test]",
            Mock(title="Title", message="Message", deep_link="/bookings"),
        )
        == "ticket"
    )


def test_inventory_reservation_conflict_and_release(client):
    data = register(client)
    parking = Parking(
        name="Demo test parking",
        address="Test",
        latitude=20,
        longitude=73,
        car_capacity=1,
    )
    db.session.add(parking)
    db.session.commit()
    body = {
        "service_type": "parking",
        "service_id": parking.id,
        "start_time": "2027-08-01T10:00:00Z",
        "end_time": "2027-08-01T12:00:00Z",
    }
    first = client.post("/api/v1/bookings", headers=headers(data), json=body)
    assert first.status_code == 201
    assert (
        client.post("/api/v1/bookings", headers=headers(data), json=body).status_code
        == 409
    )
    assert (
        client.post(
            "/api/v1/bookings/" + first.json["data"]["id"] + "/cancel",
            headers=headers(data),
        ).status_code
        == 200
    )
    assert (
        client.post("/api/v1/bookings", headers=headers(data), json=body).status_code
        == 201
    )
    assert (
        client.get("/api/v1/notifications", headers=headers(data)).json["pagination"][
            "total"
        ]
        == 3
    )


def test_nearby_and_invalid_coordinates(client):
    from app.models import Place

    db.session.add_all(
        [
            Place(
                name="Near",
                category="temple",
                address="Test",
                latitude=20,
                longitude=73,
            ),
            Place(
                name="Far", category="temple", address="Test", latitude=25, longitude=73
            ),
        ]
    )
    db.session.commit()
    data = client.get("/api/v1/places/nearby?latitude=20&longitude=73&radius=2").json
    assert [x["name"] for x in data["data"]] == ["Near"]
    assert (
        client.get(
            "/api/v1/places/nearby?latitude=200&longitude=73&radius=2"
        ).status_code
        == 400
    )
    assert client.get("/api/v1/restaurants?min_price=abc").status_code == 400
    assert client.get("/api/v1/restaurants?page=0").status_code == 400
