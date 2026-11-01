"""Bounded server-side provider adapters."""

import math
from pathlib import Path
import requests
from flask import current_app
from werkzeug.exceptions import ServiceUnavailable


def twilio(action, phone, code=None):
    cfg = current_app.config
    if not all(
        cfg.get(k)
        for k in (
            "TWILIO_ACCOUNT_SID",
            "TWILIO_AUTH_TOKEN",
            "TWILIO_VERIFY_SERVICE_SID",
        )
    ):
        raise ServiceUnavailable("SMS provider is not configured")
    try:
        result = requests.post(
            f"https://verify.twilio.com/v2/Services/{cfg['TWILIO_VERIFY_SERVICE_SID']}/{action}",
            data={"To": phone, **({"Code": code} if code else {"Channel": "sms"})},
            auth=(cfg["TWILIO_ACCOUNT_SID"], cfg["TWILIO_AUTH_TOKEN"]),
            timeout=10,
        )
        result.raise_for_status()
        return result.json().get("status") == ("approved" if code else "pending")
    except (requests.RequestException, ValueError):
        raise ServiceUnavailable("SMS provider is temporarily unavailable") from None


def gcs_bucket():
    """Use Application Default Credentials from the Cloud Run service identity."""
    from google.cloud import storage

    return storage.Client().bucket(current_app.config["GOOGLE_CLOUD_STORAGE_BUCKET"])


def store_file(key, content, mime):
    provider = str(current_app.config["STORAGE_PROVIDER"]).strip().lower()
    if provider == "gcs":
        try:
            # The precondition prevents an accidental overwrite if a key collides.
            gcs_bucket().blob(key).upload_from_string(
                content,
                content_type=mime,
                if_generation_match=0,
            )
        except Exception:
            raise ServiceUnavailable(
                "Upload storage is temporarily unavailable"
            ) from None
        return
    if provider == "local":
        root = Path(current_app.config["UPLOAD_DIRECTORY"])
        root.mkdir(parents=True, exist_ok=True)
        (root / key).write_bytes(content)
        return
    raise ServiceUnavailable("Upload storage provider is not configured")


def read_file(key):
    provider = str(current_app.config["STORAGE_PROVIDER"]).strip().lower()
    if provider == "gcs":
        try:
            return gcs_bucket().blob(key).download_as_bytes()
        except Exception:
            raise ServiceUnavailable(
                "Upload storage is temporarily unavailable"
            ) from None
    if provider == "local":
        return (Path(current_app.config["UPLOAD_DIRECTORY"]) / key).read_bytes()
    raise ServiceUnavailable("Upload storage provider is not configured")


def delete_file(key):
    provider = str(current_app.config["STORAGE_PROVIDER"]).strip().lower()
    if provider == "gcs":
        try:
            gcs_bucket().blob(key).delete()
        except Exception:
            raise ServiceUnavailable(
                "Upload storage is temporarily unavailable"
            ) from None
        return
    if provider != "local":
        raise ServiceUnavailable("Upload storage provider is not configured")
    root = Path(current_app.config["UPLOAD_DIRECTORY"]).resolve()
    target = (root / key).resolve()
    if not target.is_relative_to(root):
        raise ServiceUnavailable("Upload storage is temporarily unavailable")
    try:
        target.unlink(missing_ok=True)
    except OSError:
        raise ServiceUnavailable("Upload storage is temporarily unavailable") from None


def distance_km(lat1, lon1, lat2, lon2):
    a, b = math.radians(lat1), math.radians(lat2)
    value = (
        math.sin((b - a) / 2) ** 2
        + math.cos(a) * math.cos(b) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 6371.0088 * 2 * math.asin(min(1, math.sqrt(value)))


def route_estimate(pickup, destination):
    cfg = current_app.config
    if cfg["ROUTING_URL"]:
        coordinates = ";".join(
            f"{p['longitude']},{p['latitude']}" for p in (pickup, destination)
        )
        try:
            result = requests.get(
                f"{cfg['ROUTING_URL'].rstrip('/')}/route/v1/driving/{coordinates}",
                params={"overview": "false"},
                timeout=10,
            )
            result.raise_for_status()
            route = result.json()["routes"][0]
            distance, duration, source = (
                route["distance"] / 1000,
                route["duration"] / 60,
                "routing_provider",
            )
        except (requests.RequestException, ValueError, KeyError, IndexError):
            raise ServiceUnavailable(
                "Routing provider is temporarily unavailable"
            ) from None
    else:
        distance = distance_km(
            pickup["latitude"],
            pickup["longitude"],
            destination["latitude"],
            destination["longitude"],
        )
        duration, source = distance * 4, "straight_line_estimate"
    return {
        "distance_km": round(distance, 2),
        "estimated_duration_minutes": max(1, round(duration)),
        "estimated_fare": round(cfg["FARE_BASE"] + distance * cfg["FARE_PER_KM"]),
        "currency": "INR",
        "fare_type": "estimated",
        "source": source,
    }


def send_push(token, notification):
    if not current_app.config["EXPO_ACCESS_TOKEN"]:
        raise ServiceUnavailable("Push delivery is not configured")
    try:
        result = requests.post(
            "https://exp.host/--/api/v2/push/send",
            headers={
                "Authorization": "Bearer " + current_app.config["EXPO_ACCESS_TOKEN"]
            },
            json={
                "to": token,
                "title": notification.title,
                "body": notification.message,
                "data": {"path": notification.deep_link},
            },
            timeout=10,
        )
        result.raise_for_status()
        payload = result.json()["data"]
        if payload["status"] != "ok":
            raise ServiceUnavailable("Push provider rejected the notification")
        return payload["id"]
    except (requests.RequestException, ValueError, KeyError):
        raise ServiceUnavailable("Push provider is temporarily unavailable") from None
