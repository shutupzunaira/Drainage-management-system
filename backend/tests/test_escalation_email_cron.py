"""Escalation with a frozen clock, email failure + retry, cron secret."""

from datetime import timedelta

from freezegun import freeze_time

from app.extensions import db
from app.models import Complaint, EmailQueue
from app.services.escalation import escalate_overdue
from app.services.notifications import retry_pending_emails
from app.utils.time import utcnow

from .conftest import POOR, log_payload, make_site


def _poor(client):
    make_site("DR-01")
    r = client.post("/api/v1/logs", data=log_payload(flags=POOR), content_type="multipart/form-data")
    assert r.status_code == 201
    return r.json["complaint"]["complaint_id"]


def test_escalation_after_48h(app, as_student, admin, outbox):
    start = utcnow()
    with freeze_time(start):
        cid = _poor(as_student)
    outbox.clear()

    with freeze_time(start + timedelta(hours=47, minutes=59)):
        assert escalate_overdue()["count"] == 0
    assert db.session.get(Complaint, cid).status == "Open"

    with freeze_time(start + timedelta(hours=48, minutes=1)):
        result = escalate_overdue()
    assert result["escalated"] == [cid]
    c = db.session.get(Complaint, cid)
    assert c.status == "Escalated" and c.escalated_at is not None
    assert c.history[-1].from_status == "Open" and c.history[-1].to_status == "Escalated"
    assert c.history[-1].changed_by is None
    assert [m["to"] for m in outbox] == ["admin@bmsit.in"] and "ESCALATED" in outbox[0]["subject"]

    with freeze_time(start + timedelta(hours=60)):
        assert escalate_overdue()["count"] == 0  # not escalated twice


def test_resolved_complaints_do_not_escalate(app, as_student, admin):
    start = utcnow()
    with freeze_time(start):
        cid = _poor(as_student)
    c = db.session.get(Complaint, cid)
    c.status = "Resolved"
    db.session.commit()
    with freeze_time(start + timedelta(days=5)):
        assert escalate_overdue()["count"] == 0


def test_email_failure_does_not_block_complaint_then_retry(app, as_student, admin, outbox, monkeypatch):
    import app.services.notifications as notifications

    real = notifications._deliver

    def smtp_down(row):
        raise ConnectionError("SMTP unavailable")

    monkeypatch.setattr(notifications, "_deliver", smtp_down)
    cid = _poor(as_student)  # still succeeds
    assert db.session.get(Complaint, cid).status == "Open"
    row = EmailQueue.query.one()
    assert row.sent is False and row.attempts == 1 and "SMTP unavailable" in row.last_error

    monkeypatch.setattr(notifications, "_deliver", real)
    assert retry_pending_emails() == {"checked": 1, "sent": 1, "failed": 0}
    row = EmailQueue.query.one()
    assert row.sent is True and row.attempts == 2 and row.last_error is None
    assert len(outbox) == 1


def test_email_retry_stops_after_five_attempts(app, as_student, admin, monkeypatch):
    import app.services.notifications as notifications

    monkeypatch.setattr(notifications, "_deliver", lambda row: (_ for _ in ()).throw(OSError("down")))
    _poor(as_student)
    for _ in range(10):
        retry_pending_emails()
    row = EmailQueue.query.one()
    assert row.attempts == 5 and row.sent is False
    assert retry_pending_emails()["checked"] == 0


def test_cron_endpoints_require_secret(app, api):
    for path in ("/api/v1/cron/escalate", "/api/v1/cron/retry-emails"):
        assert api.post(path).status_code == 403
        assert api.post(path, headers={"X-Cron-Secret": "wrong"}).status_code == 403
        assert api.post(path, headers={"X-Cron-Secret": "test-cron-secret"}).status_code == 200


def test_cron_disabled_without_configured_secret(app, api):
    app.config["CRON_SECRET"] = ""
    assert api.post("/api/v1/cron/escalate", headers={"X-Cron-Secret": ""}).status_code == 503


def test_cron_escalate_via_http(app, api, as_student, admin):
    start = utcnow()
    with freeze_time(start):
        cid = _poor(as_student)
    with freeze_time(start + timedelta(hours=49)):
        r = api.post("/api/v1/cron/escalate", headers={"X-Cron-Secret": "test-cron-secret"})
    assert r.json["escalated"] == [cid]
