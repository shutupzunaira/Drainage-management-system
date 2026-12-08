"""Unauthenticated endpoints: health check, landing-page stats, client config, local media."""

from __future__ import annotations

from datetime import date

from flask import current_app, send_file
from flask_smorest import Blueprint, abort
from sqlalchemy import text

from ..extensions import db
from ..models import Complaint, HealthLog, Site
from ..services.health_score import DEDUCTIONS
from ..services.storage import LocalStorage, StorageError, get_storage
from ..utils.localtime import local_date, month_bounds_utc
from ..utils.time import iso, utcnow

blp = Blueprint("public", __name__, url_prefix="/api/v1", description="Public endpoints")


@blp.route("/health", methods=["GET"])
def health():
    try:
        db.session.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        db.session.rollback()
        db_ok = False
    body = {"status": "ok" if db_ok else "degraded", "db": "ok" if db_ok else "down", "time": iso(utcnow())}
    return body, 200 if db_ok else 503


@blp.route("/public/stats", methods=["GET"])
def public_stats():
    today: date = local_date(None)
    start, end = month_bounds_utc(today.year, today.month)
    sites = Site.query.filter_by(is_active=True).all()
    return {
        "sites_monitored": len(sites),
        "logs_this_month": HealthLog.query.filter(
            HealthLog.is_valid.is_(True), HealthLog.date_time >= start, HealthLog.date_time < end
        ).count(),
        "logs_total": HealthLog.query.filter(HealthLog.is_valid.is_(True)).count(),
        "issues_resolved": Complaint.query.filter(Complaint.status.in_(("Resolved", "Closed"))).count(),
        "status": {s: sum(1 for site in sites if site.current_status == s) for s in ("Good", "Moderate", "Poor")},
    }


@blp.route("/public/config", methods=["GET"])
def public_config():
    cfg = current_app.config
    return {
        "college_email_domains": cfg["COLLEGE_EMAIL_DOMAINS"],
        "map_center": {"lat": cfg["MAP_CENTER_LAT"], "lng": cfg["MAP_CENTER_LNG"]},
        "sla_hours": cfg["COMPLAINT_SLA_HOURS"],
        "needs_log_days": cfg["NEEDS_LOG_DAYS"],
        "max_photo_mb": cfg["MAX_PHOTO_BYTES"] // (1024 * 1024),
        "score_rule": [{"key": k, "label": label, "points": p} for k, label, p in DEDUCTIONS],
        "demo_reset_enabled": cfg["ALLOW_DEMO_RESET"],
    }


@blp.route("/media/<path:rel>", methods=["GET"])
def media(rel):
    """Serves locally stored uploads (development / self-hosted only)."""
    storage = get_storage()
    if not isinstance(storage, LocalStorage):
        abort(404, message="Not found.")
    try:
        path = storage.path_for(rel)
        resp = send_file(path, max_age=60 * 60 * 24 * 30)
    except (StorageError, FileNotFoundError):
        abort(404, message="Not found.")
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp
