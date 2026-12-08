"""Site register, QR codes and site history."""

from __future__ import annotations

import re
from datetime import timedelta

from flask import Response, current_app, request
from flask_smorest import Blueprint, abort
from marshmallow import fields, validate
from sqlalchemy import func, or_

from ..extensions import db
from ..models import CLOSED_COMPLAINT_STATUSES, SITE_TYPES, STATUSES, Complaint, HealthLog, Site
from ..services.qr import qr_png, qr_svg, site_log_url, store_qr
from ..utils.auth import current_user, login_required, roles_required
from ..utils.errors import ApiError
from ..utils.schemas import BaseSchema, TrimmedString
from ..utils.time import iso, utcnow

blp = Blueprint("sites", __name__, url_prefix="/api/v1/sites", description="Site register and QR codes")

ID_PATTERN = re.compile(r"^([A-Z]{2})-(\d{2,3})$")
LAT_RANGE = validate.Range(min=-90, max=90)
LNG_RANGE = validate.Range(min=-180, max=180)


def next_site_id(site_type: str) -> str:
    code = SITE_TYPES[site_type]
    ids = [row[0] for row in db.session.query(Site.site_id).filter(Site.site_id.like(f"{code}-%")).all()]
    numbers = [int(m.group(2)) for m in (ID_PATTERN.match(i) for i in ids) if m]
    nxt = (max(numbers) + 1) if numbers else 1
    if nxt > 999:
        abort(409, message=f"No free IDs left for type code {code}.")
    return f"{code}-{nxt:02d}"


def site_summary(site: Site, last_logs: dict | None = None, open_complaints: dict | None = None) -> dict:
    data = site.to_dict()
    last = last_logs.get(site.site_id) if last_logs is not None else None
    if last_logs is None:
        row = (
            db.session.query(func.max(HealthLog.date_time))
            .filter(HealthLog.site_id == site.site_id, HealthLog.is_valid.is_(True))
            .scalar()
        )
        last = row
    data["last_log_at"] = iso(last)
    threshold = utcnow() - timedelta(days=current_app.config["NEEDS_LOG_DAYS"])
    data["needs_log"] = site.is_active and (last is None or last < threshold)
    if open_complaints is not None:
        data["open_complaint"] = open_complaints.get(site.site_id)
    else:
        oc = (
            Complaint.query.filter(
                Complaint.site_id == site.site_id, Complaint.status.notin_(CLOSED_COMPLAINT_STATUSES)
            )
            .order_by(Complaint.created_at.desc())
            .first()
        )
        data["open_complaint"] = {"complaint_id": oc.complaint_id, "status": oc.status} if oc else None
    data["log_url"] = site_log_url(site.site_id)
    return data


def bulk_site_context() -> tuple[dict, dict]:
    last_logs = dict(
        db.session.query(HealthLog.site_id, func.max(HealthLog.date_time))
        .filter(HealthLog.is_valid.is_(True))
        .group_by(HealthLog.site_id)
        .all()
    )
    open_complaints = {}
    for c in (
        Complaint.query.filter(Complaint.status.notin_(CLOSED_COMPLAINT_STATUSES)).order_by(Complaint.created_at).all()
    ):
        open_complaints[c.site_id] = {"complaint_id": c.complaint_id, "status": c.status}
    return last_logs, open_complaints


class SiteQuery(BaseSchema):
    q = TrimmedString(load_default=None)
    status = fields.String(load_default=None, validate=validate.OneOf((*STATUSES, "Unlogged")))
    site_type = fields.String(load_default=None, validate=validate.OneOf(tuple(SITE_TYPES)))
    include_inactive = fields.Boolean(load_default=False)


class SiteCreate(BaseSchema):
    site_name = TrimmedString(required=True, validate=validate.Length(min=2, max=100))
    site_type = fields.String(required=True, validate=validate.OneOf(tuple(SITE_TYPES)))
    location = TrimmedString(required=True, validate=validate.Length(min=2, max=200))
    latitude = fields.Float(required=True, validate=LAT_RANGE)
    longitude = fields.Float(required=True, validate=LNG_RANGE)


class SiteUpdate(BaseSchema):
    site_name = TrimmedString(validate=validate.Length(min=2, max=100))
    location = TrimmedString(validate=validate.Length(min=2, max=200))
    latitude = fields.Float(validate=LAT_RANGE)
    longitude = fields.Float(validate=LNG_RANGE)
    is_active = fields.Boolean()


class NextIdQuery(BaseSchema):
    site_type = fields.String(required=True, validate=validate.OneOf(tuple(SITE_TYPES)))


@blp.route("", methods=["GET"])
@login_required
@blp.arguments(SiteQuery, location="query")
def list_sites(args):
    user = current_user()
    query = Site.query
    if not (args["include_inactive"] and user.role == "Admin"):
        query = query.filter(Site.is_active.is_(True))
    if args.get("site_type"):
        query = query.filter(Site.site_type == args["site_type"])
    if args.get("status") == "Unlogged":
        query = query.filter(Site.current_status.is_(None))
    elif args.get("status"):
        query = query.filter(Site.current_status == args["status"])
    if args.get("q"):
        like = f"%{args['q'].lower()}%"
        query = query.filter(
            or_(
                func.lower(Site.site_id).like(like),
                func.lower(Site.site_name).like(like),
                func.lower(Site.location).like(like),
            )
        )
    sites = query.order_by(Site.site_id).all()
    last_logs, open_complaints = bulk_site_context()
    return {"items": [site_summary(s, last_logs, open_complaints) for s in sites]}


@blp.route("/types", methods=["GET"])
def site_types():
    return {"items": [{"site_type": k, "code": v} for k, v in SITE_TYPES.items()]}


@blp.route("/next-id", methods=["GET"])
@roles_required("Admin")
@blp.arguments(NextIdQuery, location="query")
def preview_next_id(args):
    return {"site_id": next_site_id(args["site_type"])}


@blp.route("", methods=["POST"])
@roles_required("Admin")
@blp.arguments(SiteCreate)
def create_site(data):
    site = Site(
        site_id=next_site_id(data["site_type"]),
        site_name=data["site_name"],
        site_type=data["site_type"],
        location=data["location"],
        latitude=round(data["latitude"], 6),
        longitude=round(data["longitude"], 6),
        is_active=True,
        created_at=utcnow(),
    )
    db.session.add(site)
    db.session.flush()
    try:
        store_qr(site)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return site_summary(site), 201


@blp.route("/<string:site_id>", methods=["GET"])
@login_required
def get_site(site_id):
    site = db.session.get(Site, site_id.upper())
    user = current_user()
    if site is None or (not site.is_active and user.role != "Admin"):
        raise ApiError(404, "This QR code does not match an active site.", code="invalid_site")
    return site_summary(site)


@blp.route("/<string:site_id>", methods=["PATCH"])
@roles_required("Admin")
@blp.arguments(SiteUpdate)
def update_site(data, site_id):
    site = db.session.get(Site, site_id.upper())
    if site is None:
        abort(404, message="Site not found.")
    for key, value in data.items():
        if key in ("latitude", "longitude"):
            value = round(value, 6)
        setattr(site, key, value)
    db.session.commit()
    return site_summary(site)


@blp.route("/<string:site_id>/qr/regenerate", methods=["POST"])
@roles_required("Admin")
def regenerate_qr(site_id):
    site = db.session.get(Site, site_id.upper())
    if site is None:
        abort(404, message="Site not found.")
    store_qr(site)
    db.session.commit()
    return site_summary(site)


def _qr_response(body: bytes, mimetype: str, site_id: str, ext: str, download: bool) -> Response:
    resp = Response(body, mimetype=mimetype)
    resp.headers["Cache-Control"] = "public, max-age=3600"
    if download:
        resp.headers["Content-Disposition"] = f'attachment; filename="aquatrace-{site_id}.{ext}"'
    return resp


@blp.route("/<string:site_id>/qr.png", methods=["GET"])
def site_qr_png(site_id):
    """Public: a QR only encodes the public log URL."""
    site = db.session.get(Site, site_id.upper())
    if site is None:
        abort(404, message="Site not found.")
    return _qr_response(qr_png(site.site_id), "image/png", site.site_id, "png", request.args.get("download") == "1")


@blp.route("/<string:site_id>/qr.svg", methods=["GET"])
def site_qr_svg(site_id):
    site = db.session.get(Site, site_id.upper())
    if site is None:
        abort(404, message="Site not found.")
    return _qr_response(qr_svg(site.site_id), "image/svg+xml", site.site_id, "svg", request.args.get("download") == "1")


class HistoryQuery(BaseSchema):
    limit = fields.Integer(load_default=50, validate=validate.Range(min=1, max=500))


@blp.route("/<string:site_id>/logs", methods=["GET"])
@login_required
@blp.arguments(HistoryQuery, location="query")
def site_history(args, site_id):
    site = db.session.get(Site, site_id.upper())
    user = current_user()
    if site is None or (not site.is_active and user.role != "Admin"):
        abort(404, message="Site not found.")
    query = HealthLog.query.filter_by(site_id=site.site_id)
    if user.role != "Admin":
        query = query.filter(HealthLog.is_valid.is_(True))
    logs = query.order_by(HealthLog.date_time.desc()).limit(args["limit"]).all()
    complaints = Complaint.query.filter_by(site_id=site.site_id).order_by(Complaint.created_at.desc()).limit(20).all()
    return {
        "site": site_summary(site),
        "logs": [log.to_dict(include_user=user.role == "Admin" or log.user_id == user.user_id) for log in logs],
        "complaints": [c.to_dict() for c in complaints],
    }
