"""Verified payment and app-store subscription endpoints."""

import base64
import hashlib
import hmac
import json
import re
from datetime import datetime, timezone

import requests
from flask import Blueprint, current_app, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import BadGateway, Conflict, Forbidden, NotFound, ServiceUnavailable

from .. import response
from ..extensions import db
from ..models import Business, Restaurant, RestaurantOrder
from ..models.partners import (
    PartnerProfile,
    PartnerSubscription,
    StoreNotification,
    StoreSubscriptionPurchase,
)
from ..models.restaurant_orders import (
    PaymentRefundAttempt,
    PaymentTransaction,
    RazorpayWebhookEvent,
)
from ..schemas.common import fail, payload
from ..services.payment_gateway import (
    create_route_order,
    fetch_payment,
    reconcile_route_order,
    refund_restaurant_order,
)
from ..services.partners import start_trial
from ..services.notifications import notify
from ..utils.api import auth_required
from .restaurant_orders import MAX_RAZORPAY_ORDER_TOTAL_RUPEES

payments_bp = Blueprint("payments", __name__, url_prefix="/api/v1")


def _iso_datetime(value):
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    else:
        raise ValueError("invalid timestamp")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _account_id_hash(partner_id):
    secret = current_app.config.get("STORE_ACCOUNT_ID_SECRET", "")
    if not secret:
        raise ServiceUnavailable("Store billing is not configured")
    return hmac.new(secret.encode(), partner_id.encode(), hashlib.sha256).hexdigest()


def _store_token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _sync_partner_subscription(partner_id):
    """Project all verified store purchases into one effective entitlement."""
    subscription = PartnerSubscription.query.filter_by(
        partner_id=partner_id
    ).with_for_update().first()
    if not subscription:
        return None
    purchases = StoreSubscriptionPurchase.query.filter_by(
        partner_id=partner_id
    ).with_for_update().all()
    if not purchases:
        return subscription
    now = datetime.now(timezone.utc)
    active = [
        item
        for item in purchases
        if item.status == "ACTIVE" and _iso_datetime(item.expires_at) > now
    ]
    if active:
        effective = max(active, key=lambda item: _iso_datetime(item.expires_at))
        subscription.status = "ACTIVE"
    else:
        effective = max(purchases, key=lambda item: _iso_datetime(item.expires_at))
        subscription.status = (
            "REVOKED" if effective.status == "REVOKED" else "EXPIRED"
        )
    subscription.valid_until = effective.expires_at
    return subscription


def _mark_restaurant_payment_captured(transaction, payment_id):
    refund_states = {"refund_pending", "refund_failed", "refunded"}
    was_captured = transaction.status in {"captured", *refund_states}
    transaction.provider_payment_id = payment_id
    if transaction.status not in refund_states:
        transaction.status = "captured"
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(RestaurantOrder.id == transaction.restaurant_order_id)
        .with_for_update()
    ).scalar_one()
    order.payment_status = transaction.status if transaction.status in refund_states else "paid"
    if not was_captured:
        restaurant = db.session.get(Restaurant, order.restaurant_id)
        business = db.session.get(Business, restaurant.business_id) if restaurant else None
        if business:
            notify(
                business.owner_id,
                "Restaurant order paid",
                "The customer completed online payment for an accepted pickup order.",
                "/orders",
                "restaurant_order",
            )


def _apply_refund_webhook(event_name, refund):
    event_status = {
        "refund.created": "pending",
        "refund.processed": "processed",
        "refund.failed": "failed",
    }.get(event_name)
    provider_status = refund.get("status")
    if provider_status in {"processed", "failed"}:
        event_status = provider_status
    refund_id = refund.get("id")
    payment_id = refund.get("payment_id")
    if not event_status or not isinstance(refund_id, str) or not payment_id:
        return

    attempt = PaymentRefundAttempt.query.filter_by(
        provider_refund_id=refund_id
    ).first()
    if not attempt:
        notes = refund.get("notes") or {}
        attempt_id = notes.get("refund_attempt_id") if isinstance(notes, dict) else None
        if isinstance(attempt_id, str):
            attempt = db.session.get(PaymentRefundAttempt, attempt_id)
    if not attempt:
        return

    attempt_id = attempt.id
    candidate_transaction = db.session.get(
        PaymentTransaction, attempt.payment_transaction_id
    )
    if not candidate_transaction:
        return
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(RestaurantOrder.id == candidate_transaction.restaurant_order_id)
        .with_for_update()
    ).scalar_one_or_none()
    if not order:
        return
    transaction = db.session.execute(
        db.select(PaymentTransaction)
        .where(PaymentTransaction.id == candidate_transaction.id)
        .with_for_update()
    ).scalar_one_or_none()
    attempt = db.session.execute(
        db.select(PaymentRefundAttempt)
        .where(PaymentRefundAttempt.id == attempt_id)
        .with_for_update()
    ).scalar_one_or_none()
    if (
        not transaction
        or transaction.provider_payment_id != payment_id
        or type(refund.get("amount")) is not int
        or refund["amount"] != attempt.amount_minor
        or refund.get("currency") != transaction.currency
        or (attempt.provider_refund_id and attempt.provider_refund_id != refund_id)
    ):
        return

    attempt.provider_refund_id = refund_id
    if attempt.status != "processed":
        if event_status == "processed" or (
            event_status == "failed" and attempt.status == "pending"
        ):
            attempt.status = event_status
        elif event_status == "pending" and attempt.status != "failed":
            attempt.status = "pending"

    latest_attempt = PaymentRefundAttempt.query.filter_by(
        payment_transaction_id=transaction.id
    ).order_by(PaymentRefundAttempt.created_at.desc()).first()
    if latest_attempt and latest_attempt.id == attempt.id:
        transaction.provider_refund_id = attempt.provider_refund_id
        transaction.refund_idempotency_key = attempt.idempotency_key
        transaction.status = {
            "pending": "refund_pending",
            "failed": "refund_failed",
            "processed": "refunded",
        }[attempt.status]
        order.payment_status = transaction.status
    elif attempt.status == "processed":
        # Even if a retry was started after a failure event, a later provider
        # confirmation that any full-refund attempt processed is authoritative.
        transaction.provider_refund_id = attempt.provider_refund_id
        transaction.refund_idempotency_key = attempt.idempotency_key
        transaction.status = "refunded"
        order.payment_status = "refunded"


def _refund_late_payment_for_closed_order(order):
    if order.status not in {"cancelled", "rejected"}:
        return
    refund = refund_restaurant_order(order)
    order.payment_status = refund.status


def _required_store_token(data):
    token = data.get("purchase_token")
    if not isinstance(token, str) or not 20 <= len(token) <= 20000:
        fail("purchase_token", "A valid store purchase token is required")
    return token


def _google_purchase(token, profile):
    raw_credentials = current_app.config.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON", "")
    package_name = current_app.config.get("GOOGLE_PLAY_PACKAGE_NAME", "")
    expected_product = current_app.config.get("GOOGLE_PLAY_PRODUCT_ID", "")
    if not raw_credentials or not package_name or not expected_product:
        raise ServiceUnavailable("Google Play purchase verification is not configured")
    try:
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2 import service_account

        credentials_info = json.loads(raw_credentials)
        credentials = service_account.Credentials.from_service_account_info(
            credentials_info,
            scopes=["https://www.googleapis.com/auth/androidpublisher"],
        )
        credentials.refresh(GoogleRequest())
        result = requests.get(
            "https://androidpublisher.googleapis.com/androidpublisher/v3/"
            f"applications/{package_name}/purchases/subscriptionsv2/tokens/{token}",
            headers={"Authorization": f"Bearer {credentials.token}"},
            timeout=current_app.config.get("RAZORPAY_TIMEOUT_SECONDS", 12),
        )
    except (ValueError, KeyError, TypeError) as error:
        raise ServiceUnavailable("Google Play verification credentials are invalid") from error
    except requests.RequestException as error:
        raise ServiceUnavailable("Google Play could not verify this purchase") from error
    if not result.ok:
        raise BadGateway("Google Play rejected purchase verification")
    try:
        purchase = result.json()
        line_item = next(
            item for item in purchase.get("lineItems", [])
            if item.get("productId") == expected_product
        )
        expires_at = _iso_datetime(line_item["expiryTime"])
    except (ValueError, KeyError, TypeError, StopIteration) as error:
        raise Conflict("This Google Play purchase does not match the partner subscription") from error
    account = purchase.get("externalAccountIdentifiers") or {}
    expected_account_id = _account_id_hash(profile.id)
    if not hmac.compare_digest(
        str(account.get("obfuscatedExternalAccountId") or ""), expected_account_id
    ):
        raise Forbidden("This Google Play purchase belongs to a different partner account")
    if purchase.get("acknowledgementState") not in {
        "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
        "ACKNOWLEDGEMENT_STATE_PENDING",
    }:
        raise Conflict("Google Play has not confirmed this subscription purchase")
    state = purchase.get("subscriptionState")
    active_states = {"SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"}
    if state not in active_states or expires_at <= datetime.now(timezone.utc):
        raise Conflict("This Google Play subscription is not currently active")
    if purchase.get("acknowledgementState") == "ACKNOWLEDGEMENT_STATE_PENDING":
        # Google requires new subscription purchases to be acknowledged after
        # server-side verification. A retry is safe if the response is lost:
        # the next GET will report the acknowledged state.
        try:
            acknowledged = requests.post(
                "https://androidpublisher.googleapis.com/androidpublisher/v3/"
                f"applications/{package_name}/purchases/subscriptions/{expected_product}/"
                f"tokens/{token}:acknowledge",
                json={"externalAccountIds": {"obfuscatedAccountId": expected_account_id}},
                headers={"Authorization": f"Bearer {credentials.token}"},
                timeout=current_app.config.get("RAZORPAY_TIMEOUT_SECONDS", 12),
            )
        except requests.RequestException as error:
            raise ServiceUnavailable("Google Play purchase acknowledgement could not be confirmed") from error
        if not acknowledged.ok:
            raise BadGateway("Google Play could not acknowledge this subscription purchase")
    elif purchase.get("acknowledgementState") != "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED":
        raise Conflict("Google Play has not acknowledged this subscription purchase")
    token_digest = _store_token_hash(token)
    transaction_id = line_item.get("latestSuccessfulOrderId") or purchase.get("latestOrderId")
    return {
        "store": "google", "product_id": expected_product, "token_hash": token_digest,
        "transaction_id": transaction_id, "original_transaction_id": None,
        "expires_at": expires_at, "status": "ACTIVE",
    }


def _apple_verifier(environment):
    root_path = current_app.config.get("APPLE_ROOT_CERTIFICATES_PATH", "")
    bundle_id = current_app.config.get("APPLE_PARTNER_BUNDLE_ID", "")
    if not root_path or not bundle_id:
        raise ServiceUnavailable("Apple purchase verification is not configured")
    from pathlib import Path
    from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier

    path = Path(root_path)
    cert_paths = [path] if path.is_file() else sorted(path.glob("*.cer")) + sorted(path.glob("*.pem"))
    if not cert_paths:
        raise ServiceUnavailable("Apple trusted root certificates are not installed")
    try:
        roots = [item.read_bytes() for item in cert_paths]
        app_id = current_app.config.get("APPLE_APP_ID")
        return SignedDataVerifier(
            roots,
            True,
            environment,
            bundle_id,
            int(app_id) if app_id else None,
        )
    except (OSError, ValueError) as error:
        raise ServiceUnavailable("Apple verification configuration is invalid") from error


def _apple_decode(signed_transaction):
    from appstoreserverlibrary.models.Environment import Environment

    last_error = None
    environments = (
        (Environment.PRODUCTION, Environment.SANDBOX)
        if current_app.config.get("APPLE_APP_ID")
        else (Environment.SANDBOX, Environment.PRODUCTION)
    )
    for environment in environments:
        try:
            return _apple_verifier(environment).verify_and_decode_signed_transaction(
                signed_transaction
            )
        except ServiceUnavailable:
            raise
        except Exception as error:
            last_error = error
    raise Conflict("Apple could not verify this subscription transaction") from last_error


def _apple_decode_renewal(signed_renewal_info):
    from appstoreserverlibrary.models.Environment import Environment

    last_error = None
    environments = (
        (Environment.PRODUCTION, Environment.SANDBOX)
        if current_app.config.get("APPLE_APP_ID")
        else (Environment.SANDBOX, Environment.PRODUCTION)
    )
    for environment in environments:
        try:
            return _apple_verifier(environment).verify_and_decode_renewal_info(
                signed_renewal_info
            )
        except ServiceUnavailable:
            raise
        except Exception as error:
            last_error = error
    raise Conflict("Apple could not verify this subscription renewal status") from last_error


def _attr(value, camel, snake=None):
    if isinstance(value, dict):
        return value.get(camel, value.get(snake) if snake else None)
    return getattr(value, camel, getattr(value, snake, None) if snake else None)


def _apple_purchase(token, profile):
    expected_product = current_app.config.get("APPLE_PARTNER_PRODUCT_ID", "")
    decoded = _apple_decode(token)
    if _attr(decoded, "productId", "product_id") != expected_product:
        raise Conflict("This Apple purchase is not the partner subscription")
    if _attr(decoded, "bundleId", "bundle_id") != current_app.config.get("APPLE_PARTNER_BUNDLE_ID"):
        raise Conflict("This Apple purchase belongs to another app")
    app_account_token = str(_attr(decoded, "appAccountToken", "app_account_token") or "")
    if not hmac.compare_digest(app_account_token.lower(), profile.id.lower()):
        raise Forbidden("This Apple purchase belongs to a different partner account")
    expires_ms = _attr(decoded, "expiresDate", "expires_date")
    revoked_ms = _attr(decoded, "revocationDate", "revocation_date")
    if not expires_ms:
        raise Conflict("Apple did not return an active subscription expiry")
    expires_at = datetime.fromtimestamp(int(expires_ms) / 1000, timezone.utc)
    original_transaction_id = str(
        _attr(decoded, "originalTransactionId", "original_transaction_id") or ""
    )
    stored = StoreSubscriptionPurchase.query.filter_by(
        original_transaction_id=original_transaction_id,
        store="apple",
    ).first()
    if stored and stored.partner_id != profile.id:
        raise Forbidden("This Apple purchase belongs to a different partner account")
    if revoked_ms or (stored and stored.status == "REVOKED"):
        raise Conflict("This Apple subscription has expired or been revoked")
    if expires_at <= datetime.now(timezone.utc):
        # An expired transaction alone cannot grant access. A previously
        # verified, newer Apple grace-period notification can extend it.
        if not (
            stored
            and stored.status == "ACTIVE"
            and _iso_datetime(stored.expires_at) > datetime.now(timezone.utc)
        ):
            raise Conflict("This Apple subscription has expired or been revoked")
        expires_at = _iso_datetime(stored.expires_at)
    return {
        "store": "apple", "product_id": expected_product,
        "token_hash": _store_token_hash(token),
        "transaction_id": str(_attr(decoded, "transactionId", "transaction_id") or ""),
        "original_transaction_id": original_transaction_id,
        "expires_at": expires_at, "status": "ACTIVE",
        "signed_date_ms": _attr(decoded, "signedDate", "signed_date"),
    }


def _save_store_purchase(profile, verified, notification_id=None):
    purchase = StoreSubscriptionPurchase.query.filter_by(
        purchase_token_hash=verified["token_hash"]
    ).with_for_update().first()
    if not purchase and verified.get("original_transaction_id"):
        purchase = StoreSubscriptionPurchase.query.filter_by(
            original_transaction_id=verified["original_transaction_id"]
        ).with_for_update().first()
    if purchase and purchase.partner_id != profile.id:
        raise Forbidden("This store transaction is already linked to another partner")
    if not purchase:
        purchase = StoreSubscriptionPurchase(
            partner_id=profile.id,
            store=verified["store"],
            product_id=verified["product_id"],
            purchase_token_hash=verified["token_hash"],
            original_transaction_id=verified["original_transaction_id"] or None,
            latest_transaction_id=verified["transaction_id"] or None,
            status=verified["status"],
            expires_at=verified["expires_at"],
        )
        db.session.add(purchase)
    else:
        last_notification_date = purchase.last_notification_signed_date_ms
        transaction_signed_date = verified.get("signed_date_ms")
        stale_apple_transaction = (
            verified["store"] == "apple"
            and last_notification_date is not None
            and (
                transaction_signed_date is None
                or int(transaction_signed_date) <= last_notification_date
            )
        )
        if not stale_apple_transaction:
            purchase.purchase_token_hash = verified["token_hash"]
            purchase.status = verified["status"]
            purchase.expires_at = verified["expires_at"]
            purchase.latest_transaction_id = (
                verified["transaction_id"] or purchase.latest_transaction_id
            )
            purchase.last_notification_id = notification_id or purchase.last_notification_id
    subscription = PartnerSubscription.query.filter_by(partner_id=profile.id).with_for_update().first()
    if not subscription:
        subscription = start_trial(profile)
    db.session.flush()
    subscription = _sync_partner_subscription(profile.id)
    return purchase, subscription


@payments_bp.post("/orders/<order_id>/payments/razorpay")
@auth_required({"user"})
def create_restaurant_payment_order(order_id):
    order = db.session.execute(
        db.select(RestaurantOrder).where(
            RestaurantOrder.id == order_id,
            RestaurantOrder.customer_id == get_jwt_identity(),
        ).with_for_update()
    ).scalar_one_or_none()
    if not order:
        raise NotFound("Order not found")
    if order.payment_method != "razorpay":
        raise Conflict("This order was not submitted for online payment")
    if order.total_rupees > MAX_RAZORPAY_ORDER_TOTAL_RUPEES:
        raise Conflict("This order exceeds the Razorpay transaction limit")
    if order.status != "accepted":
        raise Conflict("The restaurant must accept the order before payment")
    if order.payment_status == "paid":
        raise Conflict("This order is already paid")
    if order.payment_status in {"refund_pending", "refunded"}:
        raise Conflict("This order cannot accept another payment")
    if order.payment_status == "unknown":
        raise Conflict("A previous payment attempt needs reconciliation")
    from ..models.entities import Restaurant as RestaurantModel
    restaurant = db.session.get(RestaurantModel, order.restaurant_id)
    business = db.session.get(Business, restaurant.business_id) if restaurant else None
    profile = PartnerProfile.query.filter_by(user_id=business.owner_id).first() if business else None
    if not profile or profile.partner_type != "RESTAURANT" or not profile.razorpay_account_id:
        raise ServiceUnavailable("Restaurant online payments are not enabled yet")
    previous = PaymentTransaction.query.filter_by(restaurant_order_id=order.id).order_by(
        PaymentTransaction.created_at.desc()
    ).with_for_update().first()
    if previous and (
        previous.status == "unknown"
        or (previous.status == "created" and not previous.provider_order_id)
    ):
        recovered = reconcile_route_order(previous, profile.razorpay_account_id)
        if not recovered:
            raise Conflict("The previous provider request was not found; contact support before retrying")
        previous.provider_order_id = recovered["id"]
        previous.status = "pending"
        order.payment_status = "pending"
        payments = (recovered.get("payments") or {}).get("items", [])
        for provider_payment in payments:
            if not provider_payment.get("id"):
                continue
            verified_payment = fetch_payment(provider_payment["id"])
            if (
                verified_payment.get("status") == "captured"
                and verified_payment.get("captured")
                and verified_payment.get("order_id") == previous.provider_order_id
                and verified_payment.get("amount") == previous.amount_minor
                and verified_payment.get("currency") == previous.currency
            ):
                _mark_restaurant_payment_captured(previous, verified_payment["id"])
                _refund_late_payment_for_closed_order(order)
                db.session.commit()
                return response({**previous.public(), "already_paid": True}, "Payment was already verified")
        db.session.commit()
    if previous and previous.status == "pending":
        return response({
            **previous.public(),
            "key_id": current_app.config["RAZORPAY_KEY_ID"],
            "order_id": previous.provider_order_id,
            "amount": previous.amount_minor,
        })
    if previous and previous.status == "failed" and previous.provider_order_id:
        # A failed attempt does not invalidate its Razorpay order. Reusing that
        # order prevents two provider orders for the same restaurant total.
        previous.status = "pending"
        order.payment_status = "pending"
        db.session.commit()
        return response({
            **previous.public(),
            "key_id": current_app.config["RAZORPAY_KEY_ID"],
            "order_id": previous.provider_order_id,
            "amount": previous.amount_minor,
        })
    if previous and previous.status == "unknown":
        raise Conflict("A previous payment order needs reconciliation before retrying")
    transaction = PaymentTransaction(
        restaurant_order_id=order.id,
        customer_id=get_jwt_identity(),
        amount_minor=order.total_rupees * 100,
        currency=order.currency,
        status="created",
    )
    db.session.add(transaction)
    db.session.flush()
    order.payment_status = "pending"
    db.session.commit()
    provider_order = create_route_order(transaction, profile.razorpay_account_id)
    return response({**transaction.public(), **provider_order}, "Payment checkout is ready", 201)


@payments_bp.post("/orders/<order_id>/payments/verify")
@auth_required({"user"})
def verify_restaurant_payment(order_id):
    data = payload()
    required = {"razorpay_order_id", "razorpay_payment_id", "razorpay_signature"}
    if set(data) != required or any(not isinstance(data[key], str) or not data[key] for key in required):
        fail("_schema", "Payment order, payment and signature are required")
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(
            RestaurantOrder.id == order_id,
            RestaurantOrder.customer_id == get_jwt_identity(),
        )
        .with_for_update()
    ).scalar_one_or_none()
    if not order:
        raise NotFound("Order not found")
    transaction = PaymentTransaction.query.filter_by(
        restaurant_order_id=order.id,
        customer_id=get_jwt_identity(),
        provider_order_id=data["razorpay_order_id"],
    ).with_for_update().first()
    if not transaction:
        raise NotFound("Payment attempt not found")
    secret = current_app.config.get("RAZORPAY_KEY_SECRET", "")
    if not secret:
        raise ServiceUnavailable("Online payments are not configured")
    expected = hmac.new(
        secret.encode(),
        f"{transaction.provider_order_id}|{data['razorpay_payment_id']}".encode(),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, data["razorpay_signature"]):
        raise Forbidden("Payment signature verification failed")
    provider_payment = fetch_payment(data["razorpay_payment_id"])
    if (
        provider_payment.get("order_id") != transaction.provider_order_id
        or provider_payment.get("amount") != transaction.amount_minor
        or provider_payment.get("currency") != transaction.currency
    ):
        raise Conflict("Payment details do not match this order")
    if provider_payment.get("status") == "captured" and provider_payment.get("captured"):
        _mark_restaurant_payment_captured(transaction, data["razorpay_payment_id"])
        _refund_late_payment_for_closed_order(order)
        db.session.commit()
        message = (
            "Order was closed before payment; refund requested"
            if order.status in {"cancelled", "rejected"}
            else "Restaurant order payment verified"
        )
        return response(order.public(), message)
    if provider_payment.get("status") == "failed":
        transaction.status = "failed"
        order.payment_status = "failed"
        db.session.commit()
        raise Conflict("Razorpay reports that payment failed")
    transaction.status = "pending"
    order.payment_status = "pending"
    db.session.commit()
    return response(order.public(), "Payment is still processing; refresh order status", 202)


@payments_bp.post("/webhooks/razorpay")
def razorpay_webhook():
    secret = current_app.config.get("RAZORPAY_WEBHOOK_SECRET", "")
    event_id = request.headers.get("x-razorpay-event-id", "")
    signature = request.headers.get("x-razorpay-signature", "")
    if not secret or not event_id or not signature:
        raise Forbidden("Razorpay webhook verification is unavailable")
    expected = hmac.new(secret.encode(), request.get_data(cache=True), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        raise Forbidden("Invalid Razorpay webhook signature")
    try:
        event = request.get_json(force=True)
    except Exception as error:
        raise Conflict("Invalid Razorpay webhook body") from error
    if RazorpayWebhookEvent.query.filter_by(id=event_id).first():
        return response(message="Duplicate webhook ignored")
    event_name = event.get("event")
    entities = event.get("payload", {})
    if event_name in {"payment.captured", "order.paid", "payment.failed"}:
        payment = (entities.get("payment") or {}).get("entity", {})
        provider_order_id = payment.get("order_id")
        candidate = PaymentTransaction.query.filter_by(
            provider_order_id=provider_order_id
        ).first()
        transaction = None
        if candidate:
            order = db.session.execute(
                db.select(RestaurantOrder)
                .where(RestaurantOrder.id == candidate.restaurant_order_id)
                .with_for_update()
            ).scalar_one_or_none()
            if order:
                transaction = db.session.execute(
                    db.select(PaymentTransaction)
                    .where(PaymentTransaction.id == candidate.id)
                    .with_for_update()
                ).scalar_one_or_none()
        if transaction and event_name != "payment.failed" and payment.get("id"):
            if payment.get("amount") != transaction.amount_minor or payment.get("currency") != transaction.currency:
                raise Conflict("Webhook payment amount does not match our record")
            _mark_restaurant_payment_captured(transaction, payment.get("id"))
            order = db.session.execute(
                db.select(RestaurantOrder)
                .where(RestaurantOrder.id == transaction.restaurant_order_id)
                .with_for_update()
            ).scalar_one()
            _refund_late_payment_for_closed_order(order)
        elif transaction and transaction.status not in {
            "captured", "refund_pending", "refund_failed", "refunded"
        }:
            transaction.status = "failed"
            order = db.session.get(RestaurantOrder, transaction.restaurant_order_id)
            if order and order.payment_status not in {
                "paid", "refund_pending", "refund_failed", "refunded"
            }:
                order.payment_status = "failed"
    elif event_name in {"refund.created", "refund.processed", "refund.failed"}:
        refund = (entities.get("refund") or {}).get("entity", {})
        _apply_refund_webhook(event_name, refund)
    db.session.add(RazorpayWebhookEvent(id=event_id))
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
    return response(message="Webhook accepted")


@payments_bp.post("/admin/orders/<order_id>/refund/retry")
@auth_required({"admin", "super_admin"})
def retry_restaurant_order_refund(order_id):
    order = db.session.execute(
        db.select(RestaurantOrder)
        .where(RestaurantOrder.id == order_id)
        .with_for_update()
    ).scalar_one_or_none()
    if not order:
        raise NotFound("Order not found")
    if order.status not in {"cancelled", "rejected"}:
        raise Conflict("Only a cancelled or rejected order can have its refund retried")
    if order.payment_status not in {"refund_pending", "refund_failed"}:
        raise Conflict("This order has no pending or failed refund to retry")
    transaction = PaymentTransaction.query.filter_by(
        restaurant_order_id=order.id
    ).order_by(PaymentTransaction.created_at.desc()).with_for_update().first()
    if not transaction or transaction.status not in {"refund_pending", "refund_failed"}:
        raise Conflict("The order refund is not in a retryable state")
    transaction = refund_restaurant_order(order)
    db.session.commit()
    return response(
        {"order": order.public(), "payment": transaction.public()},
        "Refund retry submitted; check payment status for provider confirmation",
    )


@payments_bp.put("/admin/partners/<partner_id>/razorpay-account")
@auth_required({"admin", "super_admin"})
def set_restaurant_route_account(partner_id):
    profile = db.session.get(PartnerProfile, partner_id)
    if not profile or profile.partner_type != "RESTAURANT":
        raise NotFound("Restaurant partner not found")
    business = db.session.get(Business, profile.business_id) if profile.business_id else None
    restaurant = Restaurant.query.filter_by(business_id=profile.business_id).first() if profile.business_id else None
    if (
        not business
        or business.category != "restaurant"
        or business.status != "approved"
        or not restaurant
        or not restaurant.is_active
    ):
        raise Conflict("The restaurant must be approved and active before Route setup")
    data = payload()
    account_id = data.get("linked_account_id")
    if set(data) != {"linked_account_id"} or not isinstance(account_id, str) or not re.fullmatch(r"acc_[A-Za-z0-9]{6,40}", account_id):
        fail("linked_account_id", "Provide a Razorpay Route linked account ID")
    profile.razorpay_account_id = account_id
    from .management import audit
    audit("restaurant.razorpay_account_linked", profile.id)
    db.session.commit()
    return response({"partner_id": profile.id, "linked": True}, "Restaurant Route account linked")


@payments_bp.get("/partners/me/subscription/billing-config")
@auth_required({"business_owner", "driver"})
def partner_store_billing_config():
    profile = PartnerProfile.query.filter_by(user_id=get_jwt_identity()).first()
    if not profile:
        raise NotFound("Partner profile not found")
    store = request.args.get("store")
    if store == "google":
        product_id = current_app.config.get("GOOGLE_PLAY_PRODUCT_ID", "")
        if not product_id:
            raise ServiceUnavailable("Google Play product is not configured")
        account_id = _account_id_hash(profile.id)
    elif store == "apple":
        product_id = current_app.config.get("APPLE_PARTNER_PRODUCT_ID", "")
        if not product_id:
            raise ServiceUnavailable("Apple subscription product is not configured")
        account_id = profile.id
    else:
        fail("store", "Choose apple or google")
    return response({"store": store, "product_id": product_id, "account_id": account_id, "currency": "INR"})


@payments_bp.post("/partners/me/subscription/store-purchases/verify")
@auth_required({"business_owner", "driver"})
def verify_partner_store_purchase():
    data = payload()
    if set(data) != {"store", "product_id", "purchase_token"}:
        fail("_schema", "Only store, product_id and purchase_token are accepted")
    if data.get("store") not in {"apple", "google"}:
        fail("store", "Choose apple or google")
    if not isinstance(data.get("product_id"), str):
        fail("product_id", "A store product ID is required")
    token = _required_store_token(data)
    profile = PartnerProfile.query.filter_by(user_id=get_jwt_identity()).with_for_update().first()
    if not profile:
        raise NotFound("Partner profile not found")
    verified = _apple_purchase(token, profile) if data["store"] == "apple" else _google_purchase(token, profile)
    if not hmac.compare_digest(data["product_id"], verified["product_id"]):
        raise Conflict("The purchased product does not match the server catalog")
    try:
        purchase, subscription = _save_store_purchase(profile, verified)
        db.session.commit()
    except IntegrityError as error:
        db.session.rollback()
        raise Conflict("This store transaction has already been linked") from error
    return response({
        "verified": True,
        "status": subscription.status,
        "valid_until": subscription.valid_until.isoformat(),
        "transaction_id": purchase.latest_transaction_id,
    }, "Store subscription verified")


@payments_bp.post("/webhooks/apple-store")
def apple_store_notification():
    payload_data = request.get_json(silent=True) or {}
    signed_payload = payload_data.get("signedPayload")
    if not isinstance(signed_payload, str) or len(signed_payload) > 100000:
        fail("signedPayload", "A signed App Store notification is required")
    from appstoreserverlibrary.models.Environment import Environment
    notification = None
    last_error = None
    environments = (
        (Environment.PRODUCTION, Environment.SANDBOX)
        if current_app.config.get("APPLE_APP_ID")
        else (Environment.SANDBOX, Environment.PRODUCTION)
    )
    for environment in environments:
        try:
            notification = _apple_verifier(environment).verify_and_decode_notification(signed_payload)
            break
        except ServiceUnavailable:
            raise
        except Exception as error:
            last_error = error
    if not notification:
        raise Forbidden("App Store notification signature is invalid") from last_error
    notification_id = _attr(notification, "notificationUUID", "notification_uuid")
    if not notification_id:
        raise Conflict("App Store notification has no identifier")
    if db.session.get(StoreNotification, notification_id):
        return response(message="Duplicate notification ignored")
    signed_date = _attr(notification, "signedDate", "signed_date")
    try:
        signed_date_ms = int(signed_date)
        if signed_date_ms <= 0:
            raise ValueError("signedDate must be positive")
    except (TypeError, ValueError) as error:
        raise Conflict("App Store notification has no valid signed date") from error
    data = _attr(notification, "data")
    signed_transaction = _attr(data, "signedTransactionInfo", "signed_transaction_info") if data else None
    if signed_transaction:
        decoded = _apple_decode(signed_transaction)
        original_id = str(_attr(decoded, "originalTransactionId", "original_transaction_id") or "")
        stored = StoreSubscriptionPurchase.query.filter_by(original_transaction_id=original_id).with_for_update().first()
        if stored:
            last_signed_date_ms = stored.last_notification_signed_date_ms
            if last_signed_date_ms is None or signed_date_ms > last_signed_date_ms:
                notification_type = str(
                    _attr(notification, "notificationType", "notification_type") or ""
                )
                revocation = _attr(decoded, "revocationDate", "revocation_date")
                expires_ms = _attr(decoded, "expiresDate", "expires_date")
                store_status = _attr(data, "status") if data else None
                try:
                    store_status = int(store_status) if store_status is not None else None
                except (TypeError, ValueError):
                    store_status = None

                signed_renewal = (
                    _attr(data, "signedRenewalInfo", "signed_renewal_info")
                    if data
                    else None
                )
                renewal = _apple_decode_renewal(signed_renewal) if signed_renewal else None
                grace_expires_ms = (
                    _attr(renewal, "gracePeriodExpiresDate", "grace_period_expires_date")
                    if renewal
                    else None
                )
                now = datetime.now(timezone.utc)
                transaction_expiry = (
                    datetime.fromtimestamp(int(expires_ms) / 1000, timezone.utc)
                    if expires_ms
                    else _iso_datetime(stored.expires_at)
                )
                should_revoke = notification_type in {"REFUND", "REVOKE"} or bool(revocation) or store_status == 5
                if should_revoke:
                    stored.status = "REVOKED"
                elif store_status == 4 and grace_expires_ms:
                    stored.expires_at = datetime.fromtimestamp(
                        int(grace_expires_ms) / 1000, timezone.utc
                    )
                    stored.status = "ACTIVE" if stored.expires_at > now else "EXPIRED"
                else:
                    stored.expires_at = transaction_expiry
                    if store_status == 2:
                        stored.status = "EXPIRED"
                    else:
                        # Status 1 is active; status 3 is billing retry. In
                        # either case, access does not extend past the signed
                        # transaction expiry without a verified grace period.
                        stored.status = "ACTIVE" if stored.expires_at > now else "EXPIRED"
                stored.latest_transaction_id = str(
                    _attr(decoded, "transactionId", "transaction_id")
                    or stored.latest_transaction_id
                )
                stored.last_notification_id = notification_id
                stored.last_notification_signed_date_ms = signed_date_ms
                db.session.flush()
                _sync_partner_subscription(stored.partner_id)
    db.session.add(StoreNotification(id=notification_id, store="apple"))
    db.session.commit()
    return response(message="App Store notification accepted")


@payments_bp.post("/webhooks/google-play")
def google_play_notification():
    audience = current_app.config.get("GOOGLE_PUBSUB_AUDIENCE", "")
    expected_email = current_app.config.get("GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL", "")
    authorization = request.headers.get("Authorization", "")
    if not audience or not expected_email or not authorization.startswith("Bearer "):
        raise Forbidden("Google Play notification authentication is unavailable")
    try:
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2 import id_token
        claims = id_token.verify_oauth2_token(authorization[7:], GoogleRequest(), audience)
    except Exception as error:
        raise Forbidden("Google Pub/Sub notification token is invalid") from error
    if claims.get("email") != expected_email or not claims.get("email_verified"):
        raise Forbidden("Google Pub/Sub service identity is not allowed")
    message = (request.get_json(silent=True) or {}).get("message") or {}
    message_id = message.get("messageId")
    if not isinstance(message_id, str) or not isinstance(message.get("data"), str):
        fail("message", "A valid Pub/Sub notification is required")
    notification_id = "google:" + message_id
    if db.session.get(StoreNotification, notification_id):
        return response(message="Duplicate notification ignored")
    try:
        notification = json.loads(base64.b64decode(message["data"], validate=True))
    except (ValueError, json.JSONDecodeError) as error:
        raise Conflict("Google Play notification data is invalid") from error
    if notification.get("packageName") != current_app.config.get("GOOGLE_PLAY_PACKAGE_NAME"):
        raise Forbidden("Google Play notification belongs to another app")
    subscription_event = notification.get("subscriptionNotification") or {}
    voided_event = notification.get("voidedPurchaseNotification") or {}
    token = subscription_event.get("purchaseToken") or voided_event.get("purchaseToken")
    if token:
        stored = StoreSubscriptionPurchase.query.filter_by(
            purchase_token_hash=_store_token_hash(token), store="google"
        ).with_for_update().first()
        if stored:
            profile = db.session.get(PartnerProfile, stored.partner_id)
            if voided_event:
                stored.status = "REVOKED"
            else:
                try:
                    verified = _google_purchase(token, profile)
                    stored.status = verified["status"]
                    stored.expires_at = verified["expires_at"]
                except Conflict:
                    stored.status = "EXPIRED"
            db.session.flush()
            _sync_partner_subscription(stored.partner_id)
            stored.last_notification_id = notification_id
    db.session.add(StoreNotification(id=notification_id, store="google"))
    db.session.commit()
    return response(message="Google Play notification accepted")
