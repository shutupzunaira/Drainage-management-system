"""Complaints: list/board, detail, state transitions."""

from __future__ import annotations

from flask_smorest import Blueprint, abort
from flask_smorest.fields import Upload
from marshmallow import fields, validate
from sqlalchemy import or_

from ..extensions import db
from ..models import COMPLAINT_STATUSES, Complaint, User
from ..services.complaint_fsm import (
    TransitionInputError,
    allowed_events,
    apply_transition,
    find_transition,
    transitions_table,
)
from ..services.images import process_photo
from ..services.notifications import notify_assigned, notify_status_change, send_after_commit
from ..services.storage import get_storage
from ..utils.auth import current_user, login_required, roles_required
from ..utils.schemas import BaseSchema, TrimmedString

blp = Blueprint("complaints", __name__, url_prefix="/api/v1/complaints", description="Complaints")


class ComplaintQuery(BaseSchema):
    status = fields.String(load_default=None, validate=validate.OneOf(COMPLAINT_STATUSES))
    site_id = TrimmedString(load_default=None)
    assigned_to = fields.Integer(load_default=None)
    q = TrimmedString(load_default=None)
    mine = fields.Boolean(load_default=False)
    include_closed = fields.Boolean(load_default=True)


class TransitionForm(BaseSchema):
    event = fields.String(
        required=True,
        validate=validate.OneOf(("assign", "start", "reassign", "resolve", "verify", "reject", "restart")),
    )
    staff_id = fields.Integer(load_default=None, allow_none=True)
    remarks = TrimmedString(load_default=None, allow_none=True, validate=validate.Length(max=1000))


class TransitionFiles(BaseSchema):
    after_photo = Upload(load_default=None)


def _visible(complaint: Complaint) -> bool:
    user = current_user()
    return user.role == "Admin" or (user.role == "Staff" and complaint.assigned_to == user.user_id)


def _with_actions(complaint: Complaint, detail: bool = False) -> dict:
    data = complaint.to_dict(detail=detail)
    data["allowed_events"] = allowed_events(complaint.status, current_user().role)
    return data


@blp.route("/meta", methods=["GET"])
@login_required
def meta():
    return {"statuses": list(COMPLAINT_STATUSES), "transitions": transitions_table()}


@blp.route("", methods=["GET"])
@roles_required("Admin", "Staff")
@blp.arguments(ComplaintQuery, location="query")
def list_complaints(args):
    user = current_user()
    query = Complaint.query
    if user.role == "Staff" or args["mine"]:
        query = query.filter(Complaint.assigned_to == user.user_id)
    if args.get("status"):
        query = query.filter(Complaint.status == args["status"])
    if not args["include_closed"]:
        query = query.filter(Complaint.status != "Closed")
    if args.get("site_id"):
        query = query.filter(Complaint.site_id == args["site_id"].upper())
    if args.get("assigned_to"):
        query = query.filter(Complaint.assigned_to == args["assigned_to"])
    if args.get("q"):
        q = args["q"].lstrip("#")
        conds = [Complaint.site_id.ilike(f"%{q}%")]
        if q.isdigit():
            conds.append(Complaint.complaint_id == int(q))
        query = query.filter(or_(*conds))
    items = query.order_by(Complaint.created_at.desc()).limit(500).all()
    return {"items": [_with_actions(c) for c in items]}


@blp.route("/<int:complaint_id>", methods=["GET"])
@roles_required("Admin", "Staff")
def get_complaint(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None or not _visible(complaint):
        abort(404, message="Complaint not found.")
    return _with_actions(complaint, detail=True)


@blp.route("/<int:complaint_id>/transitions", methods=["POST"])
@roles_required("Admin", "Staff")
@blp.arguments(TransitionForm, location="form")
@blp.arguments(TransitionFiles, location="files")
def transition(form, files, complaint_id):
    """Fire a state-machine event. Invalid transitions return 409.

    Send as multipart/form-data (`resolve` needs an `after_photo` file).
    """
    complaint = db.session.get(Complaint, complaint_id)
    if complaint is None or not _visible(complaint):
        abort(404, message="Complaint not found.")
    actor = current_user()
    event = form["event"]
    find_transition(complaint.status, event)  # 409 before any upload happens

    staff = None
    if event in ("assign", "reassign"):
        if not form.get("staff_id"):
            raise TransitionInputError("Choose a staff member.")
        staff = db.session.get(User, form["staff_id"])

    storage = get_storage()
    after_url = None
    photo = files.get("after_photo")
    if event == "resolve" and photo is not None:
        after_url = storage.save(process_photo(photo.read()), "after")

    email_ids: list[int] = []
    try:
        apply_transition(
            complaint,
            event,
            actor=actor,
            remarks=form.get("remarks"),
            staff=staff,
            after_photo_path=after_url,
        )
        rows = []
        if event in ("assign", "reassign"):
            rows = notify_assigned(complaint, staff)
        notify_status_change(complaint, event)
        db.session.flush()
        email_ids = [r.id for r in rows]
        db.session.commit()
    except Exception:
        db.session.rollback()
        if after_url:
            storage.delete(after_url)
        raise
    send_after_commit(email_ids)
    return _with_actions(complaint, detail=True)
