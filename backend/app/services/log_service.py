"""Log submission — one DB transaction.

Save the log + score + status, update the site, create or link a complaint and
queue notifications. On any failure everything is rolled back and the uploaded
photo is deleted again.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from flask import current_app

from ..extensions import db
from ..models import CLOSED_COMPLAINT_STATUSES, Complaint, HealthLog, Site, User
from ..utils.errors import ApiError
from ..utils.time import utcnow
from .complaint_fsm import record_history
from .health_score import compute_health_score
from .images import process_photo
from .notifications import notify_new_complaint, send_after_commit
from .storage import get_storage


@dataclass
class SubmitResult:
    log: HealthLog
    complaint: Complaint | None
    complaint_created: bool


def get_active_site_or_404(site_id: str) -> Site:
    site = db.session.get(Site, (site_id or "").upper())
    if site is None or not site.is_active:
        raise ApiError(404, "This QR code does not match an active site.", code="invalid_site")
    return site


def open_complaint_for(site_id: str) -> Complaint | None:
    return (
        Complaint.query.filter(
            Complaint.site_id == site_id,
            Complaint.status.notin_(CLOSED_COMPLAINT_STATUSES),
        )
        .order_by(Complaint.created_at.desc())
        .first()
    )


def recompute_site_status(site: Site) -> None:
    latest = (
        HealthLog.query.filter_by(site_id=site.site_id, is_valid=True)
        .order_by(HealthLog.date_time.desc(), HealthLog.log_id.desc())
        .first()
    )
    site.current_status = latest.status if latest else None


def resolve_observed_at(observed_at: datetime | None) -> datetime:
    now = utcnow()
    if observed_at is None:
        return now
    if observed_at > now + timedelta(minutes=5):
        raise ApiError(422, "The observation time is in the future.", errors={"observed_at": ["In the future."]})
    if observed_at < now - timedelta(days=current_app.config["OFFLINE_MAX_AGE_DAYS"]):
        raise ApiError(422, "This offline log is too old to submit.", errors={"observed_at": ["Too old."]})
    return observed_at


def submit_log(user: User, data: dict, photo_bytes: bytes) -> SubmitResult:
    site = get_active_site_or_404(data["site_id"])
    observed_at = resolve_observed_at(data.get("observed_at"))
    photo = process_photo(photo_bytes)  # raises ImageValidationError before anything is stored

    storage = get_storage()
    photo_url = storage.save(photo, "logs")
    email_ids: list[int] = []
    try:
        result = compute_health_score(
            blockage=data["blockage"],
            larvae=data["larvae"],
            stagnation=data["stagnation"],
            smell=data["smell"],
            floating_waste=data["floating_waste"],
            colour_abnormal=data["colour_abnormal"],
            ph_value=data["ph_value"],
            turbidity=data["turbidity"],
        )
        log = HealthLog(
            site_id=site.site_id,
            user_id=user.user_id,
            date_time=observed_at,
            colour_abnormal=data["colour_abnormal"],
            smell=data["smell"],
            floating_waste=data["floating_waste"],
            blockage=data["blockage"],
            stagnation=data["stagnation"],
            larvae=data["larvae"],
            ph_value=data["ph_value"],
            turbidity=data["turbidity"],
            photo_path=photo_url,
            remarks=(data.get("remarks") or "").strip() or None,
            health_score=result.score,
            status=result.status,
            is_valid=True,
        )
        db.session.add(log)
        db.session.flush()

        recompute_site_status(site)

        complaint = None
        created = False
        if result.status == "Poor":
            complaint = open_complaint_for(site.site_id)
            if complaint is None:
                now = utcnow()
                complaint = Complaint(
                    site_id=site.site_id,
                    log_id=log.log_id,
                    status="Open",
                    created_at=now,
                    due_at=now + timedelta(hours=current_app.config["COMPLAINT_SLA_HOURS"]),
                )
                db.session.add(complaint)
                db.session.flush()
                record_history(complaint, None, "Open", None, f"Site marked Poor (score {result.score}).")
                complaint.site = site
                complaint.log = log
                email_ids_rows = notify_new_complaint(complaint)
                created = True
            else:
                email_ids_rows = []
            log.complaint_id = complaint.complaint_id
        else:
            email_ids_rows = []

        db.session.flush()
        email_ids = [row.id for row in email_ids_rows]
        db.session.commit()
    except Exception:
        db.session.rollback()
        storage.delete(photo_url)
        raise

    send_after_commit(email_ids)
    return SubmitResult(log=log, complaint=complaint, complaint_created=created)
