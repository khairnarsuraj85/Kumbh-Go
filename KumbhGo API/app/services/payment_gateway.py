"""Backend-only Razorpay operations for restaurant pickup orders."""

import requests
from flask import current_app
from werkzeug.exceptions import BadGateway, Conflict, ServiceUnavailable

from ..extensions import db
from ..models.restaurant_orders import PaymentRefundAttempt, PaymentTransaction

RAZORPAY_API = "https://api.razorpay.com/v1"


def _credentials():
    key_id = current_app.config.get("RAZORPAY_KEY_ID", "")
    secret = current_app.config.get("RAZORPAY_KEY_SECRET", "")
    if not key_id or not secret:
        raise ServiceUnavailable("Online payments are not configured")
    return key_id, secret


def _timeout():
    return current_app.config.get("RAZORPAY_TIMEOUT_SECONDS", 12)


def create_route_order(transaction, linked_account_id):
    key_id, secret = _credentials()
    payload = {
        "amount": transaction.amount_minor,
        "currency": transaction.currency,
        "receipt": transaction.id.replace("-", "")[:40],
        "payment_capture": 1,
        "transfers": [{
            "account": linked_account_id,
            "amount": transaction.amount_minor,
            "currency": transaction.currency,
            "notes": {"restaurant_order_id": transaction.restaurant_order_id},
        }],
        "notes": {"restaurant_order_id": transaction.restaurant_order_id},
    }
    try:
        result = requests.post(
            f"{RAZORPAY_API}/orders",
            json=payload,
            auth=(key_id, secret),
            timeout=_timeout(),
        )
    except requests.RequestException as error:
        transaction.status = "unknown"
        db.session.commit()
        raise ServiceUnavailable(
            "Payment order creation could not be confirmed. Refresh the order before retrying."
        ) from error
    if not result.ok:
        transaction.status = "unknown" if result.status >= 500 else "failed"
        db.session.commit()
        if result.status >= 500:
            raise ServiceUnavailable("Razorpay order creation was not confirmed; refresh before retrying")
        raise BadGateway("Razorpay could not create a payment order")
    try:
        body = result.json()
        order_id = body.get("id")
        amount = body.get("amount")
        currency = body.get("currency")
    except (ValueError, AttributeError) as error:
        transaction.status = "unknown"
        db.session.commit()
        raise BadGateway("Razorpay returned an invalid payment order") from error
    if not order_id or amount != transaction.amount_minor or currency != transaction.currency:
        transaction.status = "unknown"
        db.session.commit()
        raise BadGateway("Razorpay payment order did not match the requested amount")
    transaction.provider_order_id = order_id
    transaction.status = "pending"
    db.session.commit()
    return {"key_id": key_id, "order_id": order_id, "amount": amount, "currency": currency}


def fetch_payment(payment_id):
    key_id, secret = _credentials()
    try:
        result = requests.get(
            f"{RAZORPAY_API}/payments/{payment_id}",
            auth=(key_id, secret),
            timeout=_timeout(),
        )
    except requests.RequestException as error:
        raise ServiceUnavailable("Could not confirm payment status with Razorpay") from error
    if not result.ok:
        raise BadGateway("Razorpay could not confirm this payment")
    try:
        return result.json()
    except ValueError as error:
        raise BadGateway("Razorpay returned an invalid payment status") from error


def reconcile_route_order(transaction, linked_account_id):
    """Recover an order created before a worker lost its Razorpay response."""
    key_id, secret = _credentials()
    receipt = transaction.id.replace("-", "")[:40]
    try:
        result = requests.get(
            f"{RAZORPAY_API}/orders",
            params=[
                ("receipt", receipt),
                ("count", 2),
                ("expand[]", "transfers"),
                ("expand[]", "payments"),
            ],
            auth=(key_id, secret),
            timeout=_timeout(),
        )
    except requests.RequestException as error:
        raise ServiceUnavailable("Could not reconcile the previous Razorpay request") from error
    if not result.ok:
        raise BadGateway("Razorpay could not reconcile the previous payment order")
    try:
        items = result.json().get("items", [])
    except (ValueError, AttributeError) as error:
        raise BadGateway("Razorpay returned an invalid reconciliation response") from error
    if not items:
        return None
    if len(items) != 1:
        raise Conflict("Multiple provider orders match this payment attempt; manual review is required")
    body = items[0]
    if (
        body.get("receipt") != receipt
        or body.get("amount") != transaction.amount_minor
        or body.get("currency") != transaction.currency
    ):
        raise Conflict("The provider order does not match this restaurant payment")
    transfer_collection = body.get("transfers") or {}
    transfers = transfer_collection.get("items", []) if isinstance(transfer_collection, dict) else transfer_collection
    if not any(
        transfer.get("account") == linked_account_id
        and transfer.get("amount") == transaction.amount_minor
        and transfer.get("currency") == transaction.currency
        for transfer in transfers or []
    ):
        raise Conflict("The provider order does not contain the expected restaurant transfer")
    if not body.get("id"):
        raise Conflict("Razorpay did not return an order identifier for reconciliation")
    return body


def refund_restaurant_order(order):
    transaction = (
        PaymentTransaction.query.filter_by(restaurant_order_id=order.id)
        .order_by(PaymentTransaction.created_at.desc())
        .with_for_update()
        .first()
    )
    if not transaction or transaction.status not in {
        "captured", "refund_pending", "refund_failed", "refunded"
    }:
        raise ServiceUnavailable("The captured restaurant payment could not be located")
    if transaction.status == "refunded":
        return transaction
    key_id, secret = _credentials()

    attempt = (
        PaymentRefundAttempt.query.filter_by(payment_transaction_id=transaction.id)
        .order_by(PaymentRefundAttempt.created_at.desc())
        .with_for_update()
        .first()
    )
    if attempt and attempt.status == "processed":
        transaction.status = "refunded"
        transaction.provider_refund_id = attempt.provider_refund_id
        transaction.refund_idempotency_key = attempt.idempotency_key
        order.payment_status = "refunded"
        return transaction

    # A retry after an uncertain network result must reuse its idempotency key.
    # Only a provider-confirmed failure allows a new attempt/key.
    if transaction.status == "refund_failed" or (attempt and attempt.status == "failed"):
        attempt = PaymentRefundAttempt(
            payment_transaction_id=transaction.id,
            amount_minor=transaction.amount_minor,
            status="pending",
        )
        db.session.add(attempt)
        db.session.flush()
        transaction.provider_refund_id = None
    elif attempt is None:
        if transaction.status != "captured":
            raise ServiceUnavailable("The pending refund attempt could not be located")
        attempt = PaymentRefundAttempt(
            payment_transaction_id=transaction.id,
            amount_minor=transaction.amount_minor,
            status="pending",
        )
        db.session.add(attempt)
        db.session.flush()
    elif attempt.status != "pending":
        raise ServiceUnavailable("The refund attempt needs reconciliation")

    if not transaction.provider_payment_id:
        raise ServiceUnavailable("The captured provider payment ID is missing")
    transaction.refund_idempotency_key = attempt.idempotency_key
    transaction.provider_refund_id = attempt.provider_refund_id
    transaction.status = "refund_pending"
    order.payment_status = "refund_pending"
    # Persist the attempt before the external call. A process crash or timeout
    # can then safely retry this exact request using the same idempotency key.
    db.session.commit()

    try:
        result = requests.post(
            f"{RAZORPAY_API}/payments/{transaction.provider_payment_id}/refund",
            json={
                "amount": transaction.amount_minor,
                "reverse_all": True,
                "notes": {
                    "restaurant_order_id": order.id,
                    "refund_attempt_id": attempt.id,
                },
            },
            headers={"X-Refund-Idempotency": attempt.idempotency_key},
            auth=(key_id, secret),
            timeout=_timeout(),
        )
    except requests.RequestException:
        # The provider may have accepted the refund before the connection was
        # lost. Keep it pending and retry with this attempt's same key.
        current_app.logger.warning(
            "Razorpay refund outcome is uncertain for order %s attempt %s",
            order.id,
            attempt.id,
        )
        return transaction
    if not result.ok:
        current_app.logger.warning(
            "Razorpay refund request remains pending for order %s attempt %s (HTTP %s)",
            order.id,
            attempt.id,
            result.status_code,
        )
        return transaction
    try:
        body = result.json()
    except (ValueError, AttributeError):
        current_app.logger.warning(
            "Razorpay returned an unreadable refund response for order %s attempt %s",
            order.id,
            attempt.id,
        )
        return transaction

    # A webhook can arrive before this response. Reacquire locks in the same
    # order as cancellation and webhook handlers before applying the response.
    db.session.refresh(order, with_for_update=True)
    db.session.refresh(transaction, with_for_update=True)
    db.session.refresh(attempt, with_for_update=True)
    refund_id = body.get("id")
    if (
        body.get("payment_id") == transaction.provider_payment_id
        and body.get("amount") == attempt.amount_minor
        and isinstance(refund_id, str)
        and refund_id
    ):
        attempt.provider_refund_id = refund_id
        transaction.provider_refund_id = refund_id
        transaction.refund_idempotency_key = attempt.idempotency_key
        if body.get("status") in {"processed", "failed"}:
            attempt.status = body["status"]
            latest_attempt = PaymentRefundAttempt.query.filter_by(
                payment_transaction_id=transaction.id
            ).order_by(PaymentRefundAttempt.created_at.desc()).first()
            if latest_attempt and latest_attempt.id == attempt.id:
                transaction.status = (
                    "refunded" if attempt.status == "processed" else "refund_failed"
                )
                order.payment_status = transaction.status
            elif attempt.status == "processed":
                transaction.status = "refunded"
                order.payment_status = "refunded"
        db.session.commit()
    return transaction
