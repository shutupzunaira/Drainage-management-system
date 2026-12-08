"""Hourly escalation: complaints past due_at become Escalated."""

from __future__ import annotations

from ..extensions import db
from ..models import Complaint
from ..utils.time import utcnow
from .complaint_fsm import apply_transition
from .notifications import notify_escalated, send_after_commit


def escalate_overdue() -> dict:
    now = utcnow()
    candidates = (
        Complaint.query.filter(
            Complaint.due_at < now,
            Complaint.status.in_(("Open", "Assigned", "In Progress")),
        )
        .order_by(Complaint.due_at)
        .all()
    )
    escalated: list[int] = []
    email_rows = []
    for complaint in candidates:
        if complaint.status == "Open" and complaint.assigned_to is not None:
            continue
        apply_transition(complaint, "escalate", actor=None, remarks="Not resolved within 48 hours.")
        email_rows += notify_escalated(complaint)
        escalated.append(complaint.complaint_id)
    db.session.flush()
    email_ids = [r.id for r in email_rows]
    db.session.commit()
    send_after_commit(email_ids)
    return {"escalated": escalated, "count": len(escalated)}
