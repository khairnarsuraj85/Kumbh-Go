import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv


# Load local settings before Config captures them; deployed environment wins.
load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)


class Config:
    # Local development is selected explicitly by .env.example. If a deployed
    # process forgets APP_ENV, assume production and validate its configuration.
    APP_ENV = os.getenv("APP_ENV", "production").strip().lower()
    API_VERSION = "1.0.0"
    SECRET_KEY = os.getenv("SECRET_KEY", "change-me-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "change-me-in-production")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///kumbh_mitra.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "*")
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    UPLOAD_MAX_BYTES = int(os.getenv("UPLOAD_MAX_BYTES", str(10 * 1024 * 1024)))
    OTP_ENABLED = os.getenv("OTP_ENABLED", "false").lower() == "true"
    OTP_MOCK_CODE = os.getenv("OTP_MOCK_CODE", "000000")
    OTP_PROVIDER = os.getenv("OTP_PROVIDER", "disabled")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=15)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)
    JWT_COOKIE_SECURE = APP_ENV not in {"development", "testing"}
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_REFRESH_COOKIE_PATH = "/api/v1/auth"
    JWT_REFRESH_CSRF_COOKIE_PATH = "/"
    JWT_COOKIE_CSRF_PROTECT = True
    MAX_CONTENT_LENGTH = UPLOAD_MAX_BYTES + 65536
    STORAGE_PROVIDER = os.getenv("STORAGE_PROVIDER", "local")
    UPLOAD_DIRECTORY = os.getenv(
        "UPLOAD_DIRECTORY",
        str(Path(__file__).resolve().parents[1] / "instance" / "uploads"),
    )
    AZURE_STORAGE_CONNECTION_STRING = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "")
    AZURE_STORAGE_ACCOUNT_URL = os.getenv("AZURE_STORAGE_ACCOUNT_URL", "")
    AZURE_STORAGE_CONTAINER = os.getenv("AZURE_STORAGE_CONTAINER", "uploads")
    TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "")
    TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "")
    TWILIO_VERIFY_SERVICE_SID = os.getenv("TWILIO_VERIFY_SERVICE_SID", "")
    ROUTING_URL = os.getenv("ROUTING_URL", "")
    FARE_BASE = float(os.getenv("FARE_BASE", "25"))
    FARE_PER_KM = float(os.getenv("FARE_PER_KM", "18"))
    EXPO_ACCESS_TOKEN = os.getenv("EXPO_ACCESS_TOKEN", "")
    RATELIMIT_DEFAULT = "200 per minute"
    TESTING = False


class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    JWT_SECRET_KEY = "test-secret-with-at-least-32-bytes-long"
    RATELIMIT_ENABLED = False
    APP_ENV = "testing"
    OTP_PROVIDER = "mock"
    JWT_COOKIE_SECURE = False


def validate_production(config):
    environment = str(config.get("APP_ENV", "")).strip().lower()
    if environment in {"development", "testing"}:
        return
    if not environment:
        raise RuntimeError("APP_ENV must be explicitly configured")
    errors = []
    for key in ("SECRET_KEY", "JWT_SECRET_KEY"):
        value = config[key]
        if len(value) < 32 or any(
            word in value.lower()
            for word in ("change-me", "example", "test-secret", "replace-with")
        ):
            errors.append(key)
    if not config["SQLALCHEMY_DATABASE_URI"].startswith("postgresql"):
        errors.append("PostgreSQL DATABASE_URL")
    if not config["RATELIMIT_STORAGE_URI"].startswith(("redis://", "rediss://")):
        errors.append("Redis RATELIMIT_STORAGE_URI")
    origins = config["CORS_ORIGINS"].split(",")
    if any("*" in value or not value.startswith("https://") for value in origins):
        errors.append("explicit HTTPS CORS_ORIGINS")
    if config["OTP_PROVIDER"] == "mock":
        errors.append("non-mock OTP_PROVIDER")
    if config["OTP_ENABLED"] and (
        config["OTP_PROVIDER"] != "twilio"
        or not all(
            config[k]
            for k in (
                "TWILIO_ACCOUNT_SID",
                "TWILIO_AUTH_TOKEN",
                "TWILIO_VERIFY_SERVICE_SID",
            )
        )
    ):
        errors.append("Twilio Verify configuration")
    if config["STORAGE_PROVIDER"] != "azure" or not (
        config["AZURE_STORAGE_ACCOUNT_URL"] or config["AZURE_STORAGE_CONNECTION_STRING"]
    ):
        errors.append("Azure private blob storage configuration")
    if errors:
        raise RuntimeError("Unsafe production configuration: " + ", ".join(errors))
