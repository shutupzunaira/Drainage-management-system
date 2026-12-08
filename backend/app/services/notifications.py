"""Email queue + in-app notifications.

Emails are written to `email_queue` inside the caller's transaction, then a
best-effort send is attempted after commit. A failed send never blocks saving:
the row stays `sent = false` and the retry job (every 10 min, max 5 attempts)
picks it up.
"""

from __future__ import annotations

import logging

from flask import current_app, render_template
from flask_mail import Message

from ..extensions import db, mail
from ..models import Complaint, EmailQueue, Notification, User
from ..utils.time import iso, utcnow

log = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Delivery
# ---------------------------------------------------------------------------
def _deliver(row: EmailQueue) -> None:
    backend = current_app.config["MAIL_BACKEND"]
    if backend == "console":
        log.info("EMAIL to=%s subject=%s (console backend, not sent)", row.to_email, row.subject)
        return
    if backend == "memory":
        current_app.extensions.setdefault("outbox", []).append(
            {"to": row.to_email, "subject": row.subject, "body": row.body_html}
        )
        return
    msg = Message(subject=row.subject, recipients=[row.to_email], html=row.body_html)
    mail.send(msg)


def send_queued(rows: list[EmailQueue]) -> tuple[int, int]:
    """Try to send each row once. Returns (sent, failed). Commits per row."""
    sent = failed = 0
    max_attempts = current_app.config["EMAIL_MAX_ATTEMPTS"]
    for row in rows:
        if row.sent or row.attempts >= max_attempts:
            continue
        row.attempts += 1
        try:
            _deliver(row)
        except Exception as exc:  # noqa: BLE001 - any SMTP failure must be swallowed
            row.last_error = f"{type(exc).__name__}: {exc}"[:2000]
            failed += 1
            log.warning("Email %s failed (attempt %s): %s", row.id, row.attempts, exc)
        else:
            row.sent = True
            row.last_error = None
            sent += 1
        db.session.commit()
    return sent, failed


def send_after_commit(ids: list[int]) -> None:
    if not ids:
        return
    try:
        rows = EmailQueue.query.filter(EmailQueue.id.in_(ids)).all()
        send_queued(rows)
    except Exception:  # noqa: BLE001
        db.session.rollback()
        log.exception("Immediate email send failed; retry job will handle it")


def retry_pending_emails(limit: int = 200) -> dict:
    max_attempts = current_app.config["EMAIL_MAX_ATTEMPTS"]
    rows = (
        EmailQueue.query.filter(EmailQueue.sent.is_(False), EmailQueue.attempts < max_attempts)
        .order_by(EmailQueue.id)
        .limit(limit)
        .all()
    )
    sent, failed = send_queued(rows)
    return {"checked": len(rows), "sent": sent, "failed": failed}


# ---------------------------------------------------------------------------
# Composition
# ---------------------------------------------------------------------------
def _admins() -> list[User]:
    return User.query.filter_by(role="Admin", is_active=True).all()


def _enqueue(to: User, subject: str, template: str, complaint: Complaint, **ctx) -> EmailQueue:
    frontend = current_app.config["FRONTEND_URL"]
    body = render_template(
        f"email/{template}.html",
        complaint=complaint,
        site=complaint.site,
        recipient=to,
        frontend_url=frontend,
        complaint_url=f"{frontend}/complaints?c={complaint.complaint_id}",
        tasks_url=f"{frontend}/tasks",
        due_at=iso(complaint.due_at),
        **ctx,
    )
    row = EmailQueue(
        to_email=to.email_id,
        subject=subject,
        body_html=body,
        complaint_id=complaint.complaint_id,
        site_id=complaint.site_id,
        attempts=0,
        sent=False,
        created_at=utcnow(),
    )
    db.session.add(row)
    return row


def _notify(user: User, title: str, body: str, link: str, kind: str) -> None:
    db.session.add(
        Notification(user_id=user.user_id, title=title, body=body, link=link, kind=kind, created_at=utcnow())
    )


def notify_new_complaint(complaint: Complaint) -> list[EmailQueue]:
    site = complaint.site
    rows = []
    for admin in _admins():
        rows.append(
            _enqueue(
                admin,
                f"[AquaTrace] New complaint #{complaint.complaint_id} — {site.site_id} {site.site_name} is Poor",
                "new_complaint",
                complaint,
                score=complaint.log.health_score if complaint.log else None,
            )
        )
        _notify(
            admin,
            f"Complaint #{complaint.complaint_id} raised",
            f"{site.site_id} · {site.site_name} was marked Poor.",
            f"/complaints?c={complaint.complaint_id}",
            "complaint_new",
        )
    return rows


def notify_assigned(complaint: Complaint, staff: User) -> list[EmailQueue]:
    site = complaint.site
    row = _enqueue(
        staff,
        f"[AquaTrace] Complaint #{complaint.complaint_id} assigned to you — {site.site_id}",
        "assigned",
        complaint,
    )
    _notify(
        staff,
        f"Complaint #{complaint.complaint_id} assigned to you",
        f"{site.site_id} · {site.site_name}. Due {iso(complaint.due_at)}.",
        "/tasks",
        "complaint_assigned",
    )
    return [row]


def notify_escalated(complaint: Complaint) -> list[EmailQueue]:
    site = complaint.site
    rows = []
    for admin in _admins():
        rows.append(
            _enqueue(
                admin,
                f"[AquaTrace] ESCALATED: complaint #{complaint.complaint_id} — {site.site_id} overdue",
                "escalated",
                complaint,
            )
        )
        _notify(
            admin,
            f"Complaint #{complaint.complaint_id} escalated",
            f"{site.site_id} · {site.site_name} passed its 48-hour deadline.",
            f"/complaints?c={complaint.complaint_id}",
            "complaint_escalated",
        )
    return rows


def notify_status_change(complaint: Complaint, event: str) -> None:
    """In-app only notifications for the rest of the lifecycle."""
    site = complaint.site
    if event == "resolve":
        for admin in _admins():
            _notify(
                admin,
                f"Complaint #{complaint.complaint_id} resolved",
                f"{site.site_id} is ready for verification.",
                f"/complaints?c={complaint.complaint_id}",
                "complaint_resolved",
            )
    elif event == "reject" and complaint.assignee:
        _notify(
            complaint.assignee,
            f"Complaint #{complaint.complaint_id} reopened",
            f"{site.site_id}: {complaint.remarks or 'the fix was not accepted.'}",
            "/tasks",
            "complaint_reopened",
        )
    elif event == "verify" and complaint.assignee:
        _notify(
            complaint.assignee,
            f"Complaint #{complaint.complaint_id} closed",
            f"{site.site_id} was verified. Thank you!",
            "/tasks",
            "complaint_closed",
        )
