"""Application configuration. Every secret comes from the environment."""

from __future__ import annotations

import os
from datetime import timedelta


def _bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, default))
    except (TypeError, ValueError):
        return default


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "sqlite:///dev.db")
    # Providers often hand out mysql:// URLs; SQLAlchemy needs an explicit driver.
    if url.startswith("mysql://"):
        url = "mysql+pymysql://" + url[len("mysql://") :]
    return url


class Config:
    ENV_NAME = os.getenv("APP_ENV", "development")
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
    DEBUG = False
    TESTING = False

    # --- Database ---------------------------------------------------------
    SQLALCHEMY_DATABASE_URI = _database_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    DB_SSL = _bool("DB_SSL", False)
    DB_SSL_CA = os.getenv("DB_SSL_CA")  # path to CA file
    DB_SSL_CA_PEM = os.getenv("DB_SSL_CA_PEM")  # CA certificate contents (for PaaS env vars)

    # --- Auth / JWT --------------------------------------------------------
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-secret-change-me-please-32b")
    JWT_TOKEN_LOCATION = ["cookies"]
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=_int("JWT_ACCESS_MINUTES", 15))
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=_int("JWT_REFRESH_DAYS", 7))
    JWT_COOKIE_SECURE = _bool("JWT_COOKIE_SECURE", False)
    JWT_COOKIE_SAMESITE = os.getenv("JWT_COOKIE_SAMESITE", "Lax")
    JWT_COOKIE_CSRF_PROTECT = True
    JWT_CSRF_IN_COOKIES = True
    JWT_ACCESS_COOKIE_PATH = "/api/"
    JWT_REFRESH_COOKIE_PATH = "/api/v1/auth/"
    JWT_SESSION_COOKIE = False

    COLLEGE_EMAIL_DOMAINS = [
        d.strip().lower().lstrip("@") for d in os.getenv("COLLEGE_EMAIL_DOMAIN", "bmsit.in").split(",") if d.strip()
    ]

    # --- URLs / CORS -------------------------------------------------------
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    PUBLIC_API_URL = os.getenv("PUBLIC_API_URL", "").rstrip("/")  # "" = same origin
    CORS_ORIGINS = [
        o.strip().rstrip("/")
        for o in os.getenv("CORS_ORIGINS", os.getenv("FRONTEND_URL", "http://localhost:5173")).split(",")
        if o.strip()
    ]

    # --- Storage -----------------------------------------------------------
    STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "local")  # local | cloudinary
    UPLOAD_DIR = os.getenv("UPLOAD_DIR", os.path.join(os.getcwd(), "uploads"))
    CLOUDINARY_URL = os.getenv("CLOUDINARY_URL")
    CLOUDINARY_FOLDER = os.getenv("CLOUDINARY_FOLDER", "aquatrace")
    MAX_PHOTO_BYTES = _int("MAX_PHOTO_BYTES", 5 * 1024 * 1024)
    MAX_CONTENT_LENGTH = _int("MAX_CONTENT_LENGTH", 12 * 1024 * 1024)

    # --- Email -------------------------------------------------------------
    MAIL_BACKEND = os.getenv("MAIL_BACKEND", "console")  # console | smtp
    MAIL_SERVER = os.getenv("MAIL_SERVER", "localhost")
    MAIL_PORT = _int("MAIL_PORT", 1025)
    MAIL_USE_TLS = _bool("MAIL_USE_TLS", False)
    MAIL_USE_SSL = _bool("MAIL_USE_SSL", False)
    MAIL_USERNAME = os.getenv("MAIL_USERNAME")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD")
    MAIL_DEFAULT_SENDER = os.getenv("MAIL_DEFAULT_SENDER", "AquaTrace <no-reply@aquatrace.local>")
    MAIL_TIMEOUT = _int("MAIL_TIMEOUT", 10)
    EMAIL_MAX_ATTEMPTS = _int("EMAIL_MAX_ATTEMPTS", 5)

    # --- Business rules ------------------------------------------------------
    COMPLAINT_SLA_HOURS = _int("COMPLAINT_SLA_HOURS", 48)
    NEEDS_LOG_DAYS = _int("NEEDS_LOG_DAYS", 7)
    REPEAT_MIN_COMPLAINTS = _int("REPEAT_MIN_COMPLAINTS", 2)
    REPEAT_MIN_POOR_LOGS = _int("REPEAT_MIN_POOR_LOGS", 3)
    OFFLINE_MAX_AGE_DAYS = _int("OFFLINE_MAX_AGE_DAYS", 7)
    MAP_CENTER_LAT = _float("MAP_CENTER_LAT", 13.1335)
    MAP_CENTER_LNG = _float("MAP_CENTER_LNG", 77.5680)

    # --- Jobs ----------------------------------------------------------------
    CRON_SECRET = os.getenv("CRON_SECRET", "")
    RUN_SCHEDULER = _bool("RUN_SCHEDULER", False)
    ALLOW_DEMO_RESET = _bool("ALLOW_DEMO_RESET", True)

    # --- Security ------------------------------------------------------------
    FORCE_HTTPS = _bool("FORCE_HTTPS", False)
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_ENABLED = _bool("RATELIMIT_ENABLED", True)
    LOGIN_RATE_LIMIT = os.getenv("LOGIN_RATE_LIMIT", "10 per minute;50 per hour")
    RATELIMIT_HEADERS_ENABLED = True

    # --- OpenAPI ---------------------------------------------------------------
    API_TITLE = "AquaTrace — Campus Water Health API"
    API_VERSION = "v1"
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/api"
    OPENAPI_JSON_PATH = "openapi.json"
    OPENAPI_SWAGGER_UI_PATH = "/docs"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/"


class DevelopmentConfig(Config):
    DEBUG = True


class ProductionConfig(Config):
    JWT_COOKIE_SECURE = _bool("JWT_COOKIE_SECURE", True)
    MAIL_BACKEND = os.getenv("MAIL_BACKEND", "smtp")
    STORAGE_BACKEND = os.getenv("STORAGE_BACKEND", "cloudinary")
    ALLOW_DEMO_RESET = _bool("ALLOW_DEMO_RESET", False)


class TestingConfig(Config):
    TESTING = True
    # CI runs the suite against MySQL 8 by setting TEST_DATABASE_URL.
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL", "sqlite://").replace("mysql://", "mysql+pymysql://", 1)
    RATELIMIT_ENABLED = False
    MAIL_BACKEND = "memory"
    STORAGE_BACKEND = "local"
    CRON_SECRET = "test-cron-secret"
    COLLEGE_EMAIL_DOMAINS = ["bmsit.in"]
    FRONTEND_URL = "http://frontend.test"
    ALLOW_DEMO_RESET = True
    RUN_SCHEDULER = False


CONFIGS = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
    "testing": TestingConfig,
}
