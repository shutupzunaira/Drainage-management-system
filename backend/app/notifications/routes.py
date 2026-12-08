"""In-app notification bell (polled by the frontend every 30s)."""

from __future__ import annotations

from flask_smorest import Blueprint, abort

from ..extensions import db
from ..models import Notification
from ..utils.auth import current_user, login_required

blp = Blueprint("notifications", __name__, url_prefix="/api/v1/notifications", description="In-app notifications")


@blp.route("", methods=["GET"])
@login_required
def list_notifications():
    user = current_user()
    items = (
        Notification.query.filter_by(user_id=user.user_id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(30)
        .all()
    )
    unread = Notification.query.filter_by(user_id=user.user_id, is_read=False).count()
    return {"items": [n.to_dict() for n in items], "unread": unread}


@blp.route("/read-all", methods=["POST"])
@login_required
def read_all():
    user = current_user()
    Notification.query.filter_by(user_id=user.user_id, is_read=False).update({"is_read": True})
    db.session.commit()
    return {"unread": 0}


@blp.route("/<int:notification_id>/read", methods=["POST"])
@login_required
def read_one(notification_id):
    user = current_user()
    item = db.session.get(Notification, notification_id)
    if item is None or item.user_id != user.user_id:
        abort(404, message="Notification not found.")
    item.is_read = True
    db.session.commit()
    return item.to_dict()
