from datetime import timedelta
from werkzeug.exceptions import Forbidden
from ..extensions import db
from ..models.partners import PartnerProfile, PartnerSubscription, SubscriptionPlan
from ..models.entities import utc_now
from .sessions import aware


def plan():
    item = db.session.get(SubscriptionPlan, "partner-monthly")
    if not item:
        item = SubscriptionPlan(
            id="partner-monthly",
            name="Partner Monthly",
            currency="INR",
            monthly_price_minor=49900,
            trial_days=10,
        )
        db.session.add(item)
        db.session.flush()
    return item


def subscription_state(subscription):
    if not subscription:
        return "NOT_STARTED"
    if (
        subscription.status in {"ACTIVE", "TRIAL"}
        and aware(subscription.valid_until) <= utc_now()
    ):
        return "EXPIRED"
    return subscription.status


def access(profile):
    subscription = PartnerSubscription.query.filter_by(partner_id=profile.id).first()
    from ..models.partners import StoreSubscriptionPurchase
    store_purchase = StoreSubscriptionPurchase.query.filter_by(
        partner_id=profile.id
    ).order_by(StoreSubscriptionPurchase.expires_at.desc()).first()
    state = subscription_state(subscription)
    verified = profile.verification_status == "APPROVED"
    return {
        "allowed": verified and state in {"ACTIVE", "TRIAL"},
        "reason": "VERIFICATION_REQUIRED"
        if not verified
        else ("SUBSCRIPTION_REQUIRED" if state not in {"ACTIVE", "TRIAL"} else None),
        "subscription": {
            "status": state,
            "valid_until": subscription.valid_until.isoformat()
            if subscription
            else None,
            "trial_started_at": subscription.trial_started_at.isoformat()
            if subscription
            else None,
            "billing_store": store_purchase.store if store_purchase else None,
            "store_product_id": store_purchase.product_id if store_purchase else None,
            "plan": plan().public(),
        },
    }


def require_access(user_id):
    profile = PartnerProfile.query.filter_by(user_id=user_id).first()
    if not profile or not access(profile)["allowed"]:
        raise Forbidden(
            "Partner verification and an active trial or subscription are required"
        )
    return profile


def start_trial(profile):
    # Call only while holding the profile row lock. Reapproval never resets the trial.
    subscription = PartnerSubscription.query.filter_by(partner_id=profile.id).first()
    if not subscription:
        selected = plan()
        now = utc_now()
        subscription = PartnerSubscription(
            partner_id=profile.id,
            plan_id=selected.id,
            status="TRIAL",
            trial_started_at=now,
            valid_until=now + timedelta(days=selected.trial_days),
        )
        db.session.add(subscription)
    return subscription
