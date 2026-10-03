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


def blob_container():
    from azure.storage.blob import BlobServiceClient
    from azure.identity import DefaultAzureCredential

    cfg = current_app.config
    if cfg.get("AZURE_STORAGE_CONNECTION_STRING"):
        client = BlobServiceClient.from_connection_string(
            cfg["AZURE_STORAGE_CONNECTION_STRING"]
        )
    else:
        client = BlobServiceClient(
            account_url=cfg["AZURE_STORAGE_ACCOUNT_URL"],
            credential=DefaultAzureCredential(),
        )
    return client.get_container_client(cfg["AZURE_STORAGE_CONTAINER"])


def store_file(key, content, mime):
    if current_app.config["STORAGE_PROVIDER"] == "azure":
        from azure.storage.blob import ContentSettings

        try:
            blob_container().upload_blob(
                key,
                content,
                overwrite=False,
                content_settings=ContentSettings(content_type=mime),
            )
        except Exception:
            raise ServiceUnavailable(
                "Upload storage is temporarily unavailable"
            ) from None
    else:
        root = Path(current_app.config["UPLOAD_DIRECTORY"])
        root.mkdir(parents=True, exist_ok=True)
        (root / key).write_bytes(content)


def read_file(key):
    if current_app.config["STORAGE_PROVIDER"] == "azure":
        try:
            return blob_container().download_blob(key).readall()
        except Exception:
            raise ServiceUnavailable(
                "Upload storage is temporarily unavailable"
            ) from None
    return (Path(current_app.config["UPLOAD_DIRECTORY"]) / key).read_bytes()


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
