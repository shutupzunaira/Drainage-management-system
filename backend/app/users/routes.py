"""Admin user management. Only Admin can create Staff/Admin, change roles or deactivate."""

from __future__ import annotations

from flask_smorest import Blueprint, abort
from marshmallow import fields, validate, validates
from sqlalchemy import func, or_

from ..auth.routes import hash_password
from ..extensions import db
from ..models import ROLES, Complaint, HealthLog, User
from ..utils.auth import current_user, roles_required
from ..utils.schemas import BaseSchema, EmailField, TrimmedString, validate_college_email, validate_password
from ..utils.time import utcnow

blp = Blueprint("users", __name__, url_prefix="/api/v1/users", description="User management (Admin)")


class UserQuery(BaseSchema):
    role = fields.String(load_default=None, validate=validate.OneOf(ROLES))
    q = TrimmedString(load_default=None)
    active = fields.Boolean(load_default=None, allow_none=True)


class UserCreate(BaseSchema):
    name = TrimmedString(required=True, validate=validate.Length(min=2, max=100))
    email_id = EmailField(required=True)
    password = fields.String(required=True, load_only=True)
    role = fields.String(required=True, validate=validate.OneOf(ROLES))
    department = TrimmedString(load_default=None, allow_none=True, validate=validate.Length(max=100))

    @validates("email_id")
    def _email(self, value, **kwargs):
        validate_college_email(value)

    @validates("password")
    def _password(self, value, **kwargs):
        validate_password(value)


class UserUpdate(BaseSchema):
    name = TrimmedString(validate=validate.Length(min=2, max=100))
    role = fields.String(validate=validate.OneOf(ROLES))
    department = TrimmedString(allow_none=True, validate=validate.Length(max=100))
    is_active = fields.Boolean()
    password = fields.String(load_only=True)

    @validates("password")
    def _password(self, value, **kwargs):
        validate_password(value)


@blp.route("", methods=["GET"])
@roles_required("Admin")
@blp.arguments(UserQuery, location="query")
def list_users(args):
    query = User.query
    if args.get("role"):
        query = query.filter(User.role == args["role"])
    if args.get("active") is not None:
        query = query.filter(User.is_active.is_(args["active"]))
    if args.get("q"):
        like = f"%{args['q'].lower()}%"
        query = query.filter(or_(func.lower(User.name).like(like), func.lower(User.email_id).like(like)))
    users = query.order_by(User.role, User.name).all()

    log_counts = dict(
        db.session.query(HealthLog.user_id, func.count(HealthLog.log_id)).group_by(HealthLog.user_id).all()
    )
    open_tasks = dict(
        db.session.query(Complaint.assigned_to, func.count(Complaint.complaint_id))
        .filter(Complaint.status.in_(("Assigned", "In Progress", "Escalated", "Reopened")))
        .group_by(Complaint.assigned_to)
        .all()
    )
    return {
        "items": [
            {**u.to_dict(), "log_count": log_counts.get(u.user_id, 0), "open_tasks": open_tasks.get(u.user_id, 0)}
            for u in users
        ]
    }


@blp.route("/staff", methods=["GET"])
@roles_required("Admin")
def list_staff():
    """Active maintenance staff with their current open workload (for assignment)."""
    staff = User.query.filter_by(role="Staff", is_active=True).order_by(User.name).all()
    open_tasks = dict(
        db.session.query(Complaint.assigned_to, func.count(Complaint.complaint_id))
        .filter(Complaint.status.in_(("Assigned", "In Progress", "Escalated", "Reopened")))
        .group_by(Complaint.assigned_to)
        .all()
    )
    return {
        "items": [{**s.brief(), "department": s.department, "open_tasks": open_tasks.get(s.user_id, 0)} for s in staff]
    }


@blp.route("", methods=["POST"])
@roles_required("Admin")
@blp.arguments(UserCreate)
def create_user(data):
    if User.query.filter_by(email_id=data["email_id"]).first():
        abort(409, message="An account with this email already exists.")
    user = User(
        name=data["name"],
        email_id=data["email_id"],
        password_hash=hash_password(data["password"]),
        role=data["role"],
        department=data.get("department"),
        is_active=True,
        created_at=utcnow(),
    )
    db.session.add(user)
    db.session.commit()
    return user.to_dict(), 201


@blp.route("/<int:user_id>", methods=["PATCH"])
@roles_required("Admin")
@blp.arguments(UserUpdate)
def update_user(data, user_id):
    user = db.session.get(User, user_id)
    if user is None:
        abort(404, message="User not found.")
    me = current_user()
    if user.user_id == me.user_id and (("role" in data and data["role"] != "Admin") or data.get("is_active") is False):
        abort(409, message="You cannot demote or deactivate your own account.")
    for key in ("name", "role", "department", "is_active"):
        if key in data:
            setattr(user, key, data[key])
    if data.get("password"):
        user.password_hash = hash_password(data["password"])
    db.session.commit()
    return user.to_dict()
