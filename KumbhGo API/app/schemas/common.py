"""Shared strict payload validation used at API boundaries."""

import math
from datetime import datetime, timezone
from marshmallow import ValidationError
from sqlalchemy import Boolean, Integer, Float, String, DateTime, JSON
from flask import request
import re


def fail(field, message):
    raise ValidationError({field: [message]})


def payload():
    value = request.get_json()
    if not isinstance(value, dict):
        fail("_schema", "A JSON object is required")
    return value


def coordinates(value):
    if not isinstance(value, dict):
        fail("coordinates", "An object is required")
    result = {}
    for key, bound in (("latitude", 90), ("longitude", 180)):
        v = value.get(key)
        if (
            isinstance(v, bool)
            or not isinstance(v, (float, int))
            or not math.isfinite(v)
            or not -bound <= v <= bound
        ):
            fail(key, "Invalid coordinate")
        result[key] = v
    return result


def timestamp(value, field):
    try:
        if not isinstance(value, str):
            raise ValueError
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if not result.tzinfo:
            raise ValueError
        return result.astimezone(timezone.utc)
    except ValueError:
        fail(field, "Use an ISO-8601 timestamp with timezone")


def model_payload(model, allowed, required=()):
    data = payload()
    for key in data:
        if key not in allowed:
            fail(key, "Unknown or protected field")
    for key in required:
        if key not in data or data[key] is None or data[key] == "":
            fail(key, "This field is required")
    for key, value in data.items():
        col = model.__table__.columns[key]
        if value is None:
            if not col.nullable:
                fail(key, "Cannot be null")
            continue
        if isinstance(col.type, Boolean):
            if not isinstance(value, bool):
                fail(key, "Use true or false")
        elif isinstance(col.type, Integer):
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                fail(key, "Use a non-negative integer")
        elif isinstance(col.type, Float):
            if (
                isinstance(value, bool)
                or not isinstance(value, (float, int))
                or not math.isfinite(value)
            ):
                fail(key, "Use a finite number")
            if key in {"latitude", "longitude"} and abs(value) > (
                90 if key == "latitude" else 180
            ):
                fail(key, "Invalid coordinate")
        elif isinstance(col.type, DateTime):
            data[key] = timestamp(value, key)
        elif isinstance(col.type, JSON):
            if key in {"images", "photos", "documents", "stops", "scheduled_times", "amenities", "cuisines"}:
                if not isinstance(value, list) or len(value) > 100:
                    fail(key, "Use an array of at most 100 items")
                if key in {"images", "photos", "documents"} and any(
                    not (
                        isinstance(x, str)
                        and len(x) <= 500
                        or key in {"images", "photos"}
                        and isinstance(x, dict)
                        and set(x) <= {"url", "category", "position"}
                        and isinstance(x.get("url"), str)
                        and len(x["url"]) <= 500
                        and isinstance(x.get("category", "other"), str)
                        and isinstance(x.get("position", 0), int)
                        and not isinstance(x.get("position", 0), bool)
                    )
                    for x in value
                ):
                    fail(key, "Use a list of file URLs or supported image entries")
                if key in {"amenities", "cuisines"} and any(
                    not isinstance(x, str) or not x.strip() or len(x) > 80
                    for x in value
                ):
                    fail(key, "Use a list of short text values")
            elif not isinstance(value, dict):
                fail(key, "Use an object")
        elif isinstance(col.type, String):
            if (
                not isinstance(value, str)
                or not value.strip()
                or len(value) > (col.type.length or 10000)
            ):
                fail(key, "Invalid text length")
            data[key] = value.strip()
            if key == "email" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
                fail(key, "Invalid email")
            if key == "phone" and not re.fullmatch(r"\+?[0-9]{3,15}", value):
                fail(key, "Invalid phone")
    enums = {
        "language": {"en-IN", "hi-IN", "mr-IN"},
        "hotel_type": {
            "hotel",
            "lodge",
            "dharamshala",
            "dormitory",
            "homestay",
            "guest_house",
            "hostel",
            "other",
        },
        "food_type": {
            "vegetarian",
            "vegan",
            "non_vegetarian",
            "mixed",
            "VEG",
            "NON_VEG",
            "EGG",
            "OTHER",
        },
        "priority": {"normal", "high", "urgent"},
    }
    categories = {
        "Business": {"restaurant", "hotel", "parking", "transport", "local_service"},
        "KumbhUpdate": {
            "transport",
            "parking",
            "route",
            "event",
            "announcement",
            "safety",
            "general",
        },
        "EmergencyContact": {"medical", "police", "fire", "general", "lost_found"},
    }
    if model.__name__ in categories:
        enums["category"] = categories[model.__name__]
    for field, choices in enums.items():
        if field in data and data[field] not in choices:
            fail(field, "Unsupported value")
    for field in ("photos", "images", "documents", "photo_url", "image"):
        if not data.get(field):
            continue
        from flask_jwt_extended import get_jwt_identity
        from ..models.security import Upload
        from ..extensions import db

        values = data[field] if isinstance(data[field], list) else [data[field]]
        for value in values:
            url = value.get("url") if isinstance(value, dict) else value
            prefix = "/api/v1/uploads/"
            item = (
                db.session.get(Upload, url[len(prefix) :])
                if isinstance(url, str) and url.startswith(prefix)
                else None
            )
            if (
                not item
                or item.owner_id != get_jwt_identity()
                or (field != "documents" and (not item.is_public or item.purpose != "photo"))
            ):
                fail(
                    field,
                    "Use a file uploaded by your account with the matching purpose",
                )
    return data
