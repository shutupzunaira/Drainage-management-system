"""Database models. Table and column names follow the approved design report exactly.

`notifications` is the only addition (in-app bell), documented in the README assumptions.
"""

from __future__ import annotations

from .extensions import db
from .utils.time import iso, utcnow

ROLES = ("Student", "Staff", "Admin")
STATUSES = ("Good", "Moderate", "Poor")
TURBIDITY = ("Clear", "Slightly turbid", "Very turbid")
SITE_TYPES = {
    "Open drain": "DR",
    "Storm water drain": "DR",
    "Manhole": "MH",
    "Sump": "SP",
    "Rainwater pit": "RW",
    "Pond": "PD",
}
COMPLAINT_STATUSES = (
    "Open",
    "Assigned",
    "In Progress",
    "Escalated",
    "Resolved",
    "Reopened",
    "Closed",
)
CLOSED_COMPLAINT_STATUSES = ("Resolved", "Closed")


class User(db.Model):
    __tablename__ = "users"

    user_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False)
    email_id = db.Column(db.String(120), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(10), nullable=False, default="Student")
    department = db.Column(db.String(100))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "user_id": self.user_id,
            "name": self.name,
            "email_id": self.email_id,
            "role": self.role,
            "department": self.department,
            "is_active": self.is_active,
            "created_at": iso(self.created_at),
        }

    def brief(self) -> dict:
        return {"user_id": self.user_id, "name": self.name, "role": self.role}


class Site(db.Model):
    __tablename__ = "sites"

    site_id = db.Column(db.String(6), primary_key=True)
    site_name = db.Column(db.String(100), nullable=False)
    site_type = db.Column(db.String(30), nullable=False)
    location = db.Column(db.String(200), nullable=False)
    latitude = db.Column(db.Numeric(9, 6), nullable=False)
    longitude = db.Column(db.Numeric(9, 6), nullable=False)
    qr_code = db.Column(db.String(500))
    current_status = db.Column(db.String(10))
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "site_id": self.site_id,
            "site_name": self.site_name,
            "site_type": self.site_type,
            "location": self.location,
            "latitude": float(self.latitude) if self.latitude is not None else None,
            "longitude": float(self.longitude) if self.longitude is not None else None,
            "qr_code": self.qr_code,
            "current_status": self.current_status,
            "is_active": self.is_active,
            "created_at": iso(self.created_at),
        }


class HealthLog(db.Model):
    __tablename__ = "health_logs"
    __table_args__ = (db.Index("ix_health_logs_site_date", "site_id", "date_time"),)

    log_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    site_id = db.Column(db.String(6), db.ForeignKey("sites.site_id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=False)
    date_time = db.Column(db.DateTime, nullable=False, default=utcnow)
    colour_abnormal = db.Column(db.Boolean, nullable=False, default=False)
    smell = db.Column(db.Boolean, nullable=False, default=False)
    floating_waste = db.Column(db.Boolean, nullable=False, default=False)
    blockage = db.Column(db.Boolean, nullable=False, default=False)
    stagnation = db.Column(db.Boolean, nullable=False, default=False)
    larvae = db.Column(db.Boolean, nullable=False, default=False)
    ph_value = db.Column(db.Numeric(3, 1), nullable=False)
    turbidity = db.Column(db.String(20), nullable=False)
    photo_path = db.Column(db.String(500))
    remarks = db.Column(db.String(500))
    health_score = db.Column(db.SmallInteger, nullable=False)
    status = db.Column(db.String(10), nullable=False)
    is_valid = db.Column(db.Boolean, nullable=False, default=True)
    complaint_id = db.Column(
        db.Integer,
        db.ForeignKey("complaints.complaint_id", use_alter=True, ondelete="SET NULL"),
        nullable=True,
    )

    site = db.relationship("Site", lazy="joined")
    user = db.relationship("User", lazy="joined")

    def to_dict(self, include_user: bool = True) -> dict:
        data = {
            "log_id": self.log_id,
            "site_id": self.site_id,
            "user_id": self.user_id,
            "date_time": iso(self.date_time),
            "colour_abnormal": self.colour_abnormal,
            "smell": self.smell,
            "floating_waste": self.floating_waste,
            "blockage": self.blockage,
            "stagnation": self.stagnation,
            "larvae": self.larvae,
            "ph_value": float(self.ph_value) if self.ph_value is not None else None,
            "turbidity": self.turbidity,
            "photo_path": self.photo_path,
            "remarks": self.remarks,
            "health_score": self.health_score,
            "status": self.status,
            "is_valid": self.is_valid,
            "complaint_id": self.complaint_id,
        }
        if include_user and self.user is not None:
            data["user"] = self.user.brief()
        return data


class Complaint(db.Model):
    __tablename__ = "complaints"
    __table_args__ = (db.Index("ix_complaints_site_status", "site_id", "status"),)

    complaint_id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    site_id = db.Column(db.String(6), db.ForeignKey("sites.site_id"), nullable=False)
    log_id = db.Column(db.Integer, db.ForeignKey("health_logs.log_id"), nullable=False)
    assigned_to = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=True)
    status = db.Column(db.String(15), nullable=False, default="Open")
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    due_at = db.Column(db.DateTime, nullable=False)
    escalated_at = db.Column(db.DateTime)
    resolved_at = db.Column(db.DateTime)
    closed_at = db.Column(db.DateTime)
    remarks = db.Column(db.String(1000))
    after_photo_path = db.Column(db.String(500))

    site = db.relationship("Site", lazy="joined")
    assignee = db.relationship("User", foreign_keys=[assigned_to], lazy="joined")
    log = db.relationship("HealthLog", foreign_keys=[log_id], lazy="joined")
    history = db.relationship(
        "ComplaintHistory",
        order_by="ComplaintHistory.changed_at, ComplaintHistory.id",
        lazy="select",
        cascade="all, delete-orphan",
    )

    def to_dict(self, detail: bool = False) -> dict:
        data = {
            "complaint_id": self.complaint_id,
            "site_id": self.site_id,
            "site": {
                "site_id": self.site.site_id,
                "site_name": self.site.site_name,
                "site_type": self.site.site_type,
                "location": self.site.location,
                "current_status": self.site.current_status,
            }
            if self.site
            else None,
            "log_id": self.log_id,
            "assigned_to": self.assigned_to,
            "assignee": self.assignee.brief() if self.assignee else None,
            "status": self.status,
            "created_at": iso(self.created_at),
            "due_at": iso(self.due_at),
            "escalated_at": iso(self.escalated_at),
            "resolved_at": iso(self.resolved_at),
            "closed_at": iso(self.closed_at),
            "remarks": self.remarks,
            "after_photo_path": self.after_photo_path,
            "before_photo_path": self.log.photo_path if self.log else None,
            "health_score": self.log.health_score if self.log else None,
        }
        if detail:
            data["history"] = [h.to_dict() for h in self.history]
            linked = (
                HealthLog.query.filter_by(complaint_id=self.complaint_id).order_by(HealthLog.date_time.desc()).all()
            )
            data["logs"] = [log.to_dict() for log in linked]
        return data


class ComplaintHistory(db.Model):
    __tablename__ = "complaint_history"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    complaint_id = db.Column(
        db.Integer, db.ForeignKey("complaints.complaint_id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status = db.Column(db.String(15))
    to_status = db.Column(db.String(15), nullable=False)
    changed_by = db.Column(db.Integer, db.ForeignKey("users.user_id"), nullable=True)
    remarks = db.Column(db.String(1000))
    changed_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    changer = db.relationship("User", lazy="joined")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "complaint_id": self.complaint_id,
            "from_status": self.from_status,
            "to_status": self.to_status,
            "changed_by": self.changed_by,
            "changed_by_name": self.changer.name if self.changer else "System",
            "remarks": self.remarks,
            "changed_at": iso(self.changed_at),
        }


class EmailQueue(db.Model):
    __tablename__ = "email_queue"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    to_email = db.Column(db.String(120), nullable=False)
    subject = db.Column(db.String(200), nullable=False)
    body_html = db.Column(db.Text, nullable=False)
    complaint_id = db.Column(db.Integer, db.ForeignKey("complaints.complaint_id", ondelete="SET NULL"), nullable=True)
    site_id = db.Column(db.String(6), nullable=True)
    attempts = db.Column(db.Integer, nullable=False, default=0)
    sent = db.Column(db.Boolean, nullable=False, default=False, index=True)
    last_error = db.Column(db.Text)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)


class Notification(db.Model):
    __tablename__ = "notifications"
    __table_args__ = (db.Index("ix_notifications_user_read", "user_id", "is_read"),)

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    title = db.Column(db.String(150), nullable=False)
    body = db.Column(db.String(500))
    link = db.Column(db.String(200))
    kind = db.Column(db.String(30), nullable=False, default="info")
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "title": self.title,
            "body": self.body,
            "link": self.link,
            "kind": self.kind,
            "is_read": self.is_read,
            "created_at": iso(self.created_at),
        }
