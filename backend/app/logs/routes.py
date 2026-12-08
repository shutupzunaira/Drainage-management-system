"""Health log submission, my logs, admin moderation."""

from __future__ import annotations

from datetime import date, timedelta

from flask_smorest import Blueprint, abort
from flask_smorest.fields import Upload
from marshmallow import fields, validate
from sqlalchemy import func

from ..extensions import db
from ..models import STATUSES, TURBIDITY, HealthLog, Site
from ..services.health_score import compute_health_score
from ..services.log_service import recompute_site_status, submit_log
from ..services.storage import get_storage
from ..utils.auth import current_user, login_required, roles_required
from ..utils.localtime import local_date
from ..utils.schemas import BaseSchema, TrimmedString
from ..utils.time import iso, to_naive_utc

blp = Blueprint("logs", __name__, url_prefix="/api/v1/logs", description="Health logs")


class LogForm(BaseSchema):
    site_id = TrimmedString(required=True, validate=validate.Length(min=4, max=6))
    colour_abnormal = fields.Boolean(required=True)
    smell = fields.Boolean(required=True)
    floating_waste = fields.Boolean(required=True)
    blockage = fields.Boolean(required=True)
    stagnation = fields.Boolean(required=True)
    larvae = fields.Boolean(required=True)
    ph_value = fields.Decimal(required=True, places=1, validate=validate.Range(min=0, max=14))
    turbidity = fields.String(required=True, validate=validate.OneOf(TURBIDITY))
    remarks = TrimmedString(load_default=None, allow_none=True, validate=validate.Length(max=500))
    observed_at = fields.AwareDateTime(load_default=None, allow_none=True, default_timezone=None)


class LogFiles(BaseSchema):
    photo = Upload(required=True)


class LogListQuery(BaseSchema):
    site_id = TrimmedString(load_default=None)
    status = fields.String(load_default=None, validate=validate.OneOf(STATUSES))
    is_valid = fields.Boolean(load_default=None, allow_none=True)
    limit = fields.Integer(load_default=100, validate=validate.Range(min=1, max=500))


class ValidityUpdate(BaseSchema):
    is_valid = fields.Boolean(required=True)
    reason = TrimmedString(load_default=None, allow_none=True, validate=validate.Length(max=300))


@blp.route("", methods=["POST"])
@login_required
@blp.arguments(LogForm, location="form")
@blp.arguments(LogFiles, location="files")
def create_log(form, files):
    """Submit a log (multipart). Scores server-side; Poor sites raise/link a complaint."""
    photo = files["photo"]
    raw = photo.read()
    observed = form.get("observed_at")
    if observed is not None:
        form["observed_at"] = to_naive_utc(observed)
    result = submit_log(current_user(), form, raw)
    log = result.log
    score = compute_health_score(
        blockage=log.blockage,
        larvae=log.larvae,
        stagnation=log.stagnation,
        smell=log.smell,
        floating_waste=log.floating_waste,
        colour_abnormal=log.colour_abnormal,
        ph_value=log.ph_value,
        turbidity=log.turbidity,
    )
    return {
        "log": log.to_dict(),
        "deductions": [{"key": k, "label": label, "points": p} for k, label, p in score.deductions],
        "complaint": result.complaint.to_dict() if result.complaint else None,
        "complaint_created": result.complaint_created,
    }, 201


@blp.route("/mine", methods=["GET"])
@login_required
def my_logs():
    user = current_user()
    logs = HealthLog.query.filter_by(user_id=user.user_id).order_by(HealthLog.date_time.desc()).limit(30).all()
    valid_dates = [
        row[0]
        for row in db.session.query(HealthLog.date_time)
        .filter(HealthLog.user_id == user.user_id, HealthLog.is_valid.is_(True))
        .all()
    ]
    days = {local_date(d) for d in valid_dates}
    streak = _streak(days, local_date(None))
    sites_count = (
        db.session.query(func.count(func.distinct(HealthLog.site_id)))
        .filter(HealthLog.user_id == user.user_id, HealthLog.is_valid.is_(True))
        .scalar()
    )
    complaints_raised = (
        db.session.query(func.count(HealthLog.log_id))
        .filter(HealthLog.user_id == user.user_id, HealthLog.status == "Poor", HealthLog.is_valid.is_(True))
        .scalar()
    )
    return {
        "items": [log.to_dict(include_user=False) for log in logs],
        "stats": {
            "total": len(valid_dates),
            "sites": sites_count or 0,
            "poor_reports": complaints_raised or 0,
            "streak_days": streak,
            "active_days": len(days),
        },
    }


def _streak(days: set[date], today: date) -> int:
    """Consecutive days with a log, ending today (or yesterday if not logged yet today)."""
    cursor = today if today in days else today - timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


@blp.route("", methods=["GET"])
@roles_required("Admin")
@blp.arguments(LogListQuery, location="query")
def list_logs(args):
    query = HealthLog.query
    if args.get("site_id"):
        query = query.filter(HealthLog.site_id == args["site_id"].upper())
    if args.get("status"):
        query = query.filter(HealthLog.status == args["status"])
    if args.get("is_valid") is not None:
        query = query.filter(HealthLog.is_valid.is_(args["is_valid"]))
    logs = query.order_by(HealthLog.date_time.desc()).limit(args["limit"]).all()
    return {"items": [log.to_dict() for log in logs]}


@blp.route("/<int:log_id>", methods=["GET"])
@login_required
def get_log(log_id):
    log = db.session.get(HealthLog, log_id)
    user = current_user()
    if log is None or (user.role != "Admin" and log.user_id != user.user_id and not log.is_valid):
        abort(404, message="Log not found.")
    data = log.to_dict(include_user=user.role == "Admin" or log.user_id == user.user_id)
    data["site"] = {"site_id": log.site.site_id, "site_name": log.site.site_name, "site_type": log.site.site_type}
    return data


@blp.route("/<int:log_id>/validity", methods=["PATCH"])
@roles_required("Admin")
@blp.arguments(ValidityUpdate)
def set_validity(data, log_id):
    """Mark a log invalid (excluded from scores, reports and repeat counts) or restore it."""
    log = db.session.get(HealthLog, log_id)
    if log is None:
        abort(404, message="Log not found.")
    log.is_valid = data["is_valid"]
    if data.get("reason"):
        note = f"[{'Invalidated' if not data['is_valid'] else 'Restored'} by admin: {data['reason']}]"
        log.remarks = f"{(log.remarks or '').strip()} {note}".strip()[:500]
    site = db.session.get(Site, log.site_id)
    db.session.flush()
    recompute_site_status(site)
    db.session.commit()
    return {"log": log.to_dict(), "site_status": site.current_status, "checked_at": iso(log.date_time)}


@blp.route("/<int:log_id>/photo", methods=["DELETE"])
@roles_required("Admin")
def remove_photo(log_id):
    """Remove a photo (e.g. one that shows faces). The log itself is kept."""
    log = db.session.get(HealthLog, log_id)
    if log is None:
        abort(404, message="Log not found.")
    if log.photo_path:
        get_storage().delete(log.photo_path)
        log.photo_path = None
        db.session.commit()
    return {"log": log.to_dict()}
