import base64
import hashlib
import hmac
import io
import json
import logging
import sys
import types
from datetime import timedelta
from unittest.mock import Mock

import requests
from PIL import Image
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.extensions import db
from app.models import Business, MenuCategory, MenuItem, Restaurant, User
from app.models.entities import utc_now
from app.models.partners import (
    PartnerProfile,
    PartnerSubscription,
    StoreSubscriptionPurchase,
    SubscriptionPlan,
)
from app.models.restaurant_orders import (
    PaymentRefundAttempt,
    PaymentTransaction,
    RestaurantOrder,
)
from app.models.security import PushDelivery, PushDevice, Upload
from app.routes import payments
from app.services.payment_gateway import refund_restaurant_order
from app.services import notifications
from werkzeug.exceptions import Conflict
from test_security_integrations import PASSWORD, headers, register


def _user(client, phone, role="user"):
    tokens = register(client, phone)
    user = User.query.filter_by(phone=phone).one()
    user.role = role
    db.session.commit()
    return user, headers(tokens)


def _restaurant_checkout(client, app):
    owner, owner_headers = _user(client, "+919700000001", "business_owner")
    customer, customer_headers = _user(client, "+919700000002")
    business = Business(
        owner_id=owner.id,
        business_name="Verified restaurant",
        owner_name=owner.name,
        phone=owner.phone,
        category="restaurant",
        address="Nashik",
        latitude=20,
        longitude=73,
        status="approved",
    )
    db.session.add(business)
    db.session.flush()
    restaurant = Restaurant(
        business_id=business.id,
        name="Verified restaurant",
        address="Nashik",
        latitude=20,
        longitude=73,
        is_open=True,
        is_active=True,
    )
    profile = PartnerProfile(
        user_id=owner.id,
        business_id=business.id,
        partner_type="RESTAURANT",
        verification_status="APPROVED",
        razorpay_account_id="acc_TestRoute123",
    )
    plan = SubscriptionPlan(
        id="partner-monthly",
        name="Partner monthly",
        currency="INR",
        monthly_price_minor=99900,
        trial_days=30,
    )
    db.session.add_all([restaurant, profile, plan])
    db.session.flush()
    subscription = PartnerSubscription(
        partner_id=profile.id,
        plan_id=plan.id,
        status="ACTIVE",
        trial_started_at=utc_now(),
        valid_until=utc_now() + timedelta(days=30),
    )
    category = MenuCategory(restaurant_id=restaurant.id, name="Meals")
    db.session.add_all([subscription, category])
    db.session.flush()
    item = MenuItem(
        restaurant_id=restaurant.id,
        category_id=category.id,
        name="Thali",
        price=250,
        food_type="VEG",
    )
    db.session.add(item)
    db.session.commit()
    app.config.update(
        RAZORPAY_KEY_ID="rzp_test_key",
        RAZORPAY_KEY_SECRET="test-payment-secret",
        RAZORPAY_WEBHOOK_SECRET="test-webhook-secret",
    )
    created = client.post(
        f"/api/v1/restaurants/{restaurant.id}/orders",
        headers=customer_headers,
        json={
            "idempotency_key": "checkout-test-001",
            "payment_method": "razorpay",
            "items": [{"menu_item_id": item.id, "quantity": 2}],
        },
    )
    assert created.status_code == 201, created.json
    order_id = created.json["data"]["id"]
    accepted = client.patch(
        f"/api/v1/businesses/{business.id}/orders/{order_id}/status",
        headers=owner_headers,
        json={"status": "accepted"},
    )
    assert accepted.status_code == 200, accepted.json
    return order_id, customer_headers


def test_old_store_purchase_cannot_override_newer_active_entitlement(app):
    user = User(name="Partner", phone="+919700000011", role="business_owner")
    user.set_password(PASSWORD)
    db.session.add(user)
    db.session.flush()
    profile = PartnerProfile(
        user_id=user.id,
        partner_type="RESTAURANT",
        verification_status="APPROVED",
    )
    plan = SubscriptionPlan(
        id="monthly",
        name="Monthly",
        currency="INR",
        monthly_price_minor=99900,
        trial_days=30,
    )
    db.session.add_all([profile, plan])
    db.session.flush()
    subscription = PartnerSubscription(
        partner_id=profile.id,
        plan_id=plan.id,
        status="ACTIVE",
        trial_started_at=utc_now(),
        valid_until=utc_now() + timedelta(days=1),
    )
    old_purchase = StoreSubscriptionPurchase(
        partner_id=profile.id,
        store="google",
        product_id="partner_monthly",
        purchase_token_hash="a" * 64,
        status="REVOKED",
        expires_at=utc_now() + timedelta(days=90),
    )
    active_purchase = StoreSubscriptionPurchase(
        partner_id=profile.id,
        store="google",
        product_id="partner_monthly",
        purchase_token_hash="b" * 64,
        status="ACTIVE",
        expires_at=utc_now() + timedelta(days=60),
    )
    db.session.add_all([subscription, old_purchase, active_purchase])
    db.session.commit()

    effective = payments._sync_partner_subscription(profile.id)
    db.session.commit()

    assert effective.status == "ACTIVE"
    assert effective.valid_until == active_purchase.expires_at


def _store_partner():
    user = User(name="Store partner", phone="+919700000015", role="business_owner")
    user.set_password(PASSWORD)
    db.session.add(user)
    db.session.flush()
    profile = PartnerProfile(
        user_id=user.id,
        partner_type="RESTAURANT",
        verification_status="APPROVED",
    )
    plan = SubscriptionPlan(
        id="store-monthly",
        name="Store monthly",
        currency="INR",
        monthly_price_minor=99900,
        trial_days=30,
    )
    db.session.add_all([profile, plan])
    db.session.flush()
    subscription = PartnerSubscription(
        partner_id=profile.id,
        plan_id=plan.id,
        status="ACTIVE",
        trial_started_at=utc_now(),
        valid_until=utc_now() + timedelta(days=60),
    )
    old_purchase = StoreSubscriptionPurchase(
        partner_id=profile.id,
        store="google",
        product_id="partner_monthly",
        purchase_token_hash=payments._store_token_hash("old-google-token-12345"),
        original_transaction_id="old-apple-original",
        latest_transaction_id="old-apple-latest",
        status="ACTIVE",
        expires_at=utc_now() + timedelta(days=10),
    )
    active_purchase = StoreSubscriptionPurchase(
        partner_id=profile.id,
        store="google",
        product_id="partner_monthly",
        purchase_token_hash=payments._store_token_hash("new-google-token-12345"),
        original_transaction_id="new-apple-original",
        latest_transaction_id="new-apple-latest",
        status="ACTIVE",
        expires_at=utc_now() + timedelta(days=60),
    )
    db.session.add_all([subscription, old_purchase, active_purchase])
    db.session.commit()
    return profile, subscription, old_purchase, active_purchase


def test_old_google_notification_keeps_replacement_purchase_active(
    client, app, monkeypatch
):
    profile, subscription, old_purchase, active_purchase = _store_partner()
    app.config.update(
        GOOGLE_PUBSUB_AUDIENCE="https://api.example.test/webhooks/google-play",
        GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL="pubsub@example.test",
        GOOGLE_PLAY_PACKAGE_NAME="com.kumbhgopartner",
    )
    monkeypatch.setattr(
        "google.oauth2.id_token.verify_oauth2_token",
        lambda token, request, audience: {
            "email": "pubsub@example.test",
            "email_verified": True,
        },
    )
    monkeypatch.setattr(
        payments,
        "_google_purchase",
        Mock(side_effect=Conflict("Old subscription expired")),
    )
    notification = {
        "packageName": "com.kumbhgopartner",
        "subscriptionNotification": {"purchaseToken": "old-google-token-12345"},
    }
    envelope = {
        "message": {
            "messageId": "google-event-1",
            "data": base64.b64encode(json.dumps(notification).encode()).decode(),
        }
    }
    result = client.post(
        "/api/v1/webhooks/google-play",
        headers={"Authorization": "Bearer verified-pubsub-token"},
        json=envelope,
    )
    assert result.status_code == 200, result.json
    assert old_purchase.status == "EXPIRED"
    assert subscription.status == "ACTIVE"
    assert subscription.valid_until == active_purchase.expires_at


def test_old_apple_notification_keeps_replacement_purchase_active(
    client, monkeypatch
):
    profile, subscription, old_purchase, active_purchase = _store_partner()
    old_purchase.store = "apple"
    active_purchase.store = "apple"
    db.session.commit()
    notification = {
        "notificationUUID": "apple-event-1",
        "signedDate": int(utc_now().timestamp() * 1000),
        "notificationType": "REVOKE",
        "data": {"signedTransactionInfo": "signed-old-transaction", "status": 5},
    }
    verifier = Mock()
    verifier.verify_and_decode_notification.return_value = notification
    package = types.ModuleType("appstoreserverlibrary")
    models = types.ModuleType("appstoreserverlibrary.models")
    environment_module = types.ModuleType(
        "appstoreserverlibrary.models.Environment"
    )
    environment_module.Environment = types.SimpleNamespace(
        PRODUCTION="production", SANDBOX="sandbox"
    )
    monkeypatch.setitem(sys.modules, "appstoreserverlibrary", package)
    monkeypatch.setitem(sys.modules, "appstoreserverlibrary.models", models)
    monkeypatch.setitem(
        sys.modules,
        "appstoreserverlibrary.models.Environment",
        environment_module,
    )
    monkeypatch.setattr(payments, "_apple_verifier", lambda environment: verifier)
    monkeypatch.setattr(
        payments,
        "_apple_decode",
        lambda token: {
            "originalTransactionId": "old-apple-original",
            "transactionId": "old-apple-revoked",
            "revocationDate": int(utc_now().timestamp() * 1000),
            "expiresDate": int(old_purchase.expires_at.timestamp() * 1000),
        },
    )
    result = client.post(
        "/api/v1/webhooks/apple-store",
        json={"signedPayload": "signed-apple-notification"},
    )
    assert result.status_code == 200, result.json
    assert old_purchase.status == "REVOKED"
    assert subscription.status == "ACTIVE"
    assert subscription.valid_until == active_purchase.expires_at


def test_registration_unique_constraint_race_returns_conflict(client, monkeypatch):
    original_flush = db.session.flush
    calls = 0

    def racing_flush(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            raise IntegrityError("duplicate user", {}, Exception("unique"))
        return original_flush(*args, **kwargs)

    monkeypatch.setattr(db.session, "flush", racing_flush)
    result = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Concurrent user",
            "phone": "+919700000012",
            "password": PASSWORD,
        },
    )
    assert result.status_code == 409
    assert result.json["error"]["code"] == "CONFLICT"


def test_saved_place_duplicate_is_conflict_but_database_failure_is_not(
    client, monkeypatch
):
    tokens = register(client, "+919700000016")
    auth = headers(tokens)
    body = {"place_id": "place-1", "place_type": "place"}
    assert client.post(
        "/api/v1/users/me/saved-places", headers=auth, json=body
    ).status_code == 201
    assert client.post(
        "/api/v1/users/me/saved-places", headers=auth, json=body
    ).status_code == 409

    monkeypatch.setattr(
        db.session,
        "commit",
        Mock(side_effect=SQLAlchemyError("database unavailable")),
    )
    failure = client.post(
        "/api/v1/users/me/saved-places",
        headers=auth,
        json={"place_id": "place-2", "place_type": "place"},
    )
    assert failure.status_code == 500
    assert failure.json["error"]["code"] == "INTERNAL_ERROR"


def test_push_delivery_exception_is_logged_and_remains_retryable(
    client, monkeypatch, caplog
):
    register(client, "+919700000017")
    user = User.query.filter_by(phone="+919700000017").one()
    device = PushDevice(user_id=user.id, token="ExponentPushToken[logging-test]")
    db.session.add(device)
    db.session.flush()
    notifications.notify(user.id, "Booking", "Test delivery")
    db.session.commit()
    monkeypatch.setattr(
        notifications,
        "send_push",
        Mock(side_effect=RuntimeError("provider unavailable")),
    )

    with caplog.at_level(logging.ERROR, logger="app.services.notifications"):
        assert notifications.deliver_pending() == 0

    delivery = PushDelivery.query.one()
    assert delivery.status == "pending"
    assert delivery.attempts == 1
    assert "Push delivery failed" in caplog.text
    assert delivery.id in caplog.text


def test_failed_upload_commit_removes_stored_object(client, monkeypatch):
    tokens = register(client, "+919700000013")
    removed = []
    monkeypatch.setattr("app.routes.uploads.store_file", lambda key, data, mime: None)
    monkeypatch.setattr("app.routes.uploads.delete_file", removed.append)
    monkeypatch.setattr(
        db.session,
        "commit",
        Mock(side_effect=SQLAlchemyError("database commit failed")),
    )
    image = Image.new("RGB", (2, 2), "white")
    content = io.BytesIO()
    image.save(content, format="JPEG")
    content.seek(0)
    result = client.post(
        "/api/v1/uploads",
        headers=headers(tokens),
        data={"purpose": "photo", "file": (content, "photo.jpg", "image/jpeg")},
        content_type="multipart/form-data",
    )
    assert result.status_code == 500
    assert len(removed) == 1


def test_failed_delete_commit_restores_stored_object(client, monkeypatch):
    tokens = register(client, "+919700000014")
    user = User.query.filter_by(phone="+919700000014").one()
    upload = Upload(
        owner_id=user.id,
        storage_key="recoverable.jpg",
        mime_type="image/jpeg",
        size=5,
        purpose="photo",
        is_public=True,
    )
    db.session.add(upload)
    db.session.commit()
    restored = []
    monkeypatch.setattr("app.routes.uploads.read_file", lambda key: b"image")
    monkeypatch.setattr("app.routes.uploads.delete_file", lambda key: None)
    monkeypatch.setattr(
        "app.routes.uploads.store_file",
        lambda key, data, mime: restored.append((key, data, mime)),
    )
    monkeypatch.setattr(
        db.session,
        "commit",
        Mock(side_effect=SQLAlchemyError("database commit failed")),
    )
    result = client.delete(f"/api/v1/uploads/{upload.id}", headers=headers(tokens))
    assert result.status_code == 500
    assert restored == [("recoverable.jpg", b"image", "image/jpeg")]


def test_restaurant_order_payment_webhook_and_refund_flow(
    client, app, monkeypatch
):
    order_id, customer_headers = _restaurant_checkout(client, app)

    def create_order(transaction, linked_account_id):
        assert linked_account_id == "acc_TestRoute123"
        transaction.provider_order_id = "order_checkout_1"
        transaction.status = "pending"
        db.session.commit()
        return {
            "key_id": "rzp_test_key",
            "order_id": transaction.provider_order_id,
            "amount": transaction.amount_minor,
            "currency": "INR",
        }

    monkeypatch.setattr(payments, "create_route_order", create_order)
    checkout = client.post(
        f"/api/v1/orders/{order_id}/payments/razorpay",
        headers=customer_headers,
    )
    assert checkout.status_code == 201, checkout.json
    assert checkout.json["data"]["amount"] == 50_000

    event = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_checkout_1",
                    "order_id": "order_checkout_1",
                    "amount": 50_000,
                    "currency": "INR",
                }
            }
        },
    }
    raw = json.dumps(event, separators=(",", ":")).encode()
    signature = hmac.new(
        app.config["RAZORPAY_WEBHOOK_SECRET"].encode(), raw, hashlib.sha256
    ).hexdigest()
    webhook_headers = {
        "Content-Type": "application/json",
        "x-razorpay-event-id": "event_checkout_1",
        "x-razorpay-signature": signature,
    }
    webhook = client.post(
        "/api/v1/webhooks/razorpay", data=raw, headers=webhook_headers
    )
    assert webhook.status_code == 200, webhook.json
    assert db.session.get(RestaurantOrder, order_id).payment_status == "paid"
    duplicate = client.post(
        "/api/v1/webhooks/razorpay", data=raw, headers=webhook_headers
    )
    assert duplicate.status_code == 200
    assert duplicate.json["message"] == "Duplicate webhook ignored"

    def request_refund(order):
        transaction = PaymentTransaction.query.filter_by(
            restaurant_order_id=order.id
        ).one()
        transaction.status = "refund_pending"
        order.payment_status = "refund_pending"
        return transaction

    monkeypatch.setattr(
        "app.services.payment_gateway.refund_restaurant_order", request_refund
    )
    cancelled = client.post(
        f"/api/v1/orders/{order_id}/cancel", headers=customer_headers
    )
    assert cancelled.status_code == 200, cancelled.json
    assert cancelled.json["data"]["status"] == "cancelled"
    assert cancelled.json["data"]["payment_status"] == "refund_pending"


def test_refund_retry_reuses_the_pending_attempt_idempotency_key(
    client, app, monkeypatch
):
    order_id, _ = _restaurant_checkout(client, app)
    order = db.session.get(RestaurantOrder, order_id)
    transaction = PaymentTransaction(
        restaurant_order_id=order.id,
        customer_id=order.customer_id,
        provider_order_id="order_refund_1",
        provider_payment_id="pay_refund_1",
        amount_minor=order.total_rupees * 100,
        currency="INR",
        status="captured",
    )
    order.payment_status = "paid"
    order.status = "cancelled"
    db.session.add(transaction)
    db.session.commit()

    successful = Mock(
        ok=True,
        json=lambda: {
            "id": "rfnd_1",
            "payment_id": "pay_refund_1",
            "amount": transaction.amount_minor,
            "status": "processed",
        },
    )
    post = Mock(side_effect=[requests.RequestException("timeout"), successful])
    monkeypatch.setattr("app.services.payment_gateway.requests.post", post)

    first = refund_restaurant_order(order)
    assert first.status == "refund_pending"
    second = refund_restaurant_order(order)
    assert second.status == "refunded"
    attempts = PaymentRefundAttempt.query.filter_by(
        payment_transaction_id=transaction.id
    ).all()
    assert len(attempts) == 1
    assert post.call_args_list[0].kwargs["headers"]["X-Refund-Idempotency"] == (
        post.call_args_list[1].kwargs["headers"]["X-Refund-Idempotency"]
    )
