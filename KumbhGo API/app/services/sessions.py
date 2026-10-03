from datetime import timedelta, timezone
from flask_jwt_extended import create_access_token, create_refresh_token, decode_token
from ..extensions import db
from ..models.entities import utc_now
from ..models.security import AuthSession, uid


def issue_tokens(user, session=None):
    if session is None:
        session = AuthSession(
            id=uid(), user_id=user.id, expires_at=utc_now() + timedelta(days=30)
        )
        db.session.add(session)
    claims = {"sid": session.id, "role": user.role}
    refresh = create_refresh_token(identity=user.id, additional_claims=claims)
    session.refresh_jti = decode_token(refresh)["jti"]
    db.session.commit()
    return {
        "user": user.public(),
        "access_token": create_access_token(identity=user.id, additional_claims=claims),
        "refresh_token": refresh,
    }


def aware(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
