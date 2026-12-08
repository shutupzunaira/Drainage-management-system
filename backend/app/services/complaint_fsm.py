"""Complaint state machine — an explicit transition table.

Invalid transitions raise TransitionError (mapped to HTTP 409 by the API).
Every applied transition writes a complaint_history row.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta

from flask import current_app

from ..extensions import db
from ..models import Complaint, ComplaintHistory, User
from ..utils.time import utcnow

SYSTEM = "System"


@dataclass(frozen=True)
class Transition:
    event: str
    sources: tuple[str, ...]
    target: str
    actor: str  # "Admin" | "Staff" | "System"
    label: str


TRANSITIONS: tuple[Transition, ...] = (
    Transition("assign", ("Open",), "Assigned", "Admin", "Assign staff"),
    Transition("start", ("Assigned",), "In Progress", "Staff", "Start work"),
    Transition("escalate", ("Open", "Assigned", "In Progress"), "Escalated", SYSTEM, "Escalate (48h overdue)"),
    Transition("reassign", ("Escalated",), "Assigned", "Admin", "Reassign staff"),
    Transition("resolve", ("In Progress",), "Resolved", "Staff", "Mark resolved"),
    Transition("verify", ("Resolved",), "Closed", "Admin", "Verify & close"),
    Transition("reject", ("Resolved",), "Reopened", "Admin", "Reject & reopen"),
    Transition("restart", ("Reopened",), "In Progress", "Staff", "Restart work"),
)

_BY_EVENT = {t.event: t for t in TRANSITIONS}


class TransitionError(Exception):
    """Raised for a transition the table does not allow (HTTP 409)."""

    status_code = 409


class TransitionPermissionError(Exception):
    """Raised when the actor's role may not fire this event (HTTP 403)."""

    status_code = 403


class TransitionInputError(Exception):
    """Raised when required input (staff, after-photo, remarks) is missing (HTTP 422)."""

    status_code = 422


def find_transition(current: str, event: str) -> Transition:
    transition = _BY_EVENT.get(event)
    if transition is None:
        raise TransitionError(f"Unknown event '{event}'.")
    if current not in transition.sources:
        raise TransitionError(f"Cannot '{event}' a complaint that is '{current}'.")
    return transition


def allowed_events(current: str, role: str | None = None) -> list[str]:
    return [t.event for t in TRANSITIONS if current in t.sources and (role is None or t.actor == role)]


def transitions_table() -> list[dict]:
    return [
        {"event": t.event, "from": list(t.sources), "to": t.target, "actor": t.actor, "label": t.label}
        for t in TRANSITIONS
    ]


def record_history(
    complaint: Complaint, from_status: str | None, to_status: str, actor_id: int | None, remarks: str | None
) -> ComplaintHistory:
    entry = ComplaintHistory(
        complaint_id=complaint.complaint_id,
        from_status=from_status,
        to_status=to_status,
        changed_by=actor_id,
        remarks=remarks,
        changed_at=utcnow(),
    )
    db.session.add(entry)
    return entry


def apply_transition(
    complaint: Complaint,
    event: str,
    *,
    actor: User | None,
    remarks: str | None = None,
    staff: User | None = None,
    after_photo_path: str | None = None,
) -> Complaint:
    """Validate and apply `event` to `complaint`. Does not commit."""
    transition = find_transition(complaint.status, event)
    now = utcnow()

    # --- who may fire it -------------------------------------------------------
    if transition.actor == SYSTEM:
        if actor is not None:
            raise TransitionPermissionError("Only the scheduler can escalate complaints.")
    else:
        if actor is None or actor.role != transition.actor:
            raise TransitionPermissionError(f"Only {transition.actor} can '{event}'.")
        if transition.actor == "Staff" and complaint.assigned_to != actor.user_id:
            raise TransitionPermissionError("This complaint is not assigned to you.")

    # --- event-specific rules -------------------------------------------------
    if event in ("assign", "reassign"):
        if staff is None or staff.role != "Staff" or not staff.is_active:
            raise TransitionInputError("Choose an active maintenance staff member.")
        complaint.assigned_to = staff.user_id
        if event == "reassign":
            complaint.due_at = now + timedelta(hours=current_app.config["COMPLAINT_SLA_HOURS"])
    elif event == "escalate":
        if complaint.status == "Open" and complaint.assigned_to is not None:
            raise TransitionError("Only unassigned Open complaints escalate from Open.")
        complaint.escalated_at = now
    elif event == "resolve":
        if not after_photo_path:
            raise TransitionInputError("An after-photo is required to resolve.")
        if not remarks or not remarks.strip():
            raise TransitionInputError("Remarks are required to resolve.")
        complaint.after_photo_path = after_photo_path
        complaint.resolved_at = now
    elif event == "verify":
        complaint.closed_at = now
    elif event == "reject":
        if not remarks or not remarks.strip():
            raise TransitionInputError("Say why the work is rejected.")
        complaint.resolved_at = None

    if remarks:
        complaint.remarks = remarks.strip()[:1000]

    from_status = complaint.status
    complaint.status = transition.target
    record_history(complaint, from_status, transition.target, actor.user_id if actor else None, remarks)
    return complaint
