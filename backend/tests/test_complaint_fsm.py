"""State machine: every valid transition, invalid ones rejected (409), permissions."""

from datetime import timedelta

import pytest
from freezegun import freeze_time

from app.extensions import db
from app.models import Complaint, ComplaintHistory, HealthLog, Site
from app.services.complaint_fsm import (
    TRANSITIONS,
    TransitionError,
    TransitionInputError,
    TransitionPermissionError,
    allowed_events,
    apply_transition,
)
from app.utils.time import utcnow

from .conftest import POOR, jpeg_bytes, log_payload, make_site, make_user


def _complaint(student, status="Open", assigned=None):
    if db.session.get(Site, "DR-09") is None:
        make_site("DR-09")
    log = HealthLog(
        site_id="DR-09",
        user_id=student.user_id,
        date_time=utcnow(),
        ph_value=7,
        turbidity="Clear",
        health_score=2,
        status="Poor",
        blockage=True,
        larvae=True,
        stagnation=True,
    )
    db.session.add(log)
    db.session.flush()
    c = Complaint(
        site_id="DR-09",
        log_id=log.log_id,
        status=status,
        created_at=utcnow(),
        due_at=utcnow() + timedelta(hours=48),
        assigned_to=assigned.user_id if assigned else None,
    )
    db.session.add(c)
    db.session.commit()
    return c


def test_table_matches_report():
    table = {(src, t.event): t.target for t in TRANSITIONS for src in t.sources}
    assert table == {
        ("Open", "assign"): "Assigned",
        ("Assigned", "start"): "In Progress",
        ("Open", "escalate"): "Escalated",
        ("Assigned", "escalate"): "Escalated",
        ("In Progress", "escalate"): "Escalated",
        ("Escalated", "reassign"): "Assigned",
        ("In Progress", "resolve"): "Resolved",
        ("Resolved", "verify"): "Closed",
        ("Resolved", "reject"): "Reopened",
        ("Reopened", "restart"): "In Progress",
    }


def test_full_happy_path_with_reject_and_history(app, admin, staff, student):
    c = _complaint(student)
    apply_transition(c, "assign", actor=admin, staff=staff)
    assert c.status == "Assigned" and c.assigned_to == staff.user_id
    apply_transition(c, "start", actor=staff)
    assert c.status == "In Progress"
    apply_transition(c, "resolve", actor=staff, remarks="Cleared", after_photo_path="/x.jpg")
    assert c.status == "Resolved" and c.resolved_at is not None
    apply_transition(c, "reject", actor=admin, remarks="Still blocked")
    assert c.status == "Reopened" and c.resolved_at is None
    apply_transition(c, "restart", actor=staff)
    apply_transition(c, "resolve", actor=staff, remarks="Flushed again", after_photo_path="/y.jpg")
    apply_transition(c, "verify", actor=admin)
    assert c.status == "Closed" and c.closed_at is not None
    db.session.commit()
    hist = [
        (h.from_status, h.to_status)
        for h in ComplaintHistory.query.filter_by(complaint_id=c.complaint_id).order_by(ComplaintHistory.id)
    ]
    assert hist == [
        ("Open", "Assigned"),
        ("Assigned", "In Progress"),
        ("In Progress", "Resolved"),
        ("Resolved", "Reopened"),
        ("Reopened", "In Progress"),
        ("In Progress", "Resolved"),
        ("Resolved", "Closed"),
    ]


def test_escalated_reassign_resets_due(app, admin, staff, student):
    other = make_user("Staff", "staff2@bmsit.in")
    c = _complaint(student, status="Assigned", assigned=staff)
    apply_transition(c, "escalate", actor=None)
    assert c.status == "Escalated" and c.escalated_at is not None
    with freeze_time(utcnow() + timedelta(hours=5)):
        apply_transition(c, "reassign", actor=admin, staff=other)
        assert c.status == "Assigned" and c.assigned_to == other.user_id
        assert c.due_at == utcnow() + timedelta(hours=48)


@pytest.mark.parametrize(
    "status,event",
    [
        ("Open", "start"),
        ("Open", "resolve"),
        ("Open", "verify"),
        ("Assigned", "resolve"),
        ("Assigned", "assign"),
        ("In Progress", "verify"),
        ("Resolved", "start"),
        ("Resolved", "escalate"),
        ("Closed", "reject"),
        ("Closed", "assign"),
        ("Escalated", "start"),
        ("Reopened", "resolve"),
        ("Open", "explode"),
    ],
)
def test_invalid_transitions_raise(app, student, admin, status, event):
    c = _complaint(student, status=status)
    with pytest.raises(TransitionError):
        apply_transition(c, event, actor=admin)


def test_wrong_role_and_wrong_staff(app, admin, staff, student):
    other = make_user("Staff", "staff3@bmsit.in")
    c = _complaint(student, status="Assigned", assigned=staff)
    with pytest.raises(TransitionPermissionError):
        apply_transition(c, "start", actor=admin)  # Admin cannot start work
    with pytest.raises(TransitionPermissionError):
        apply_transition(c, "start", actor=other)  # not assigned to them
    with pytest.raises(TransitionPermissionError):
        apply_transition(c, "escalate", actor=admin)  # system only


def test_resolve_needs_photo_and_remarks(app, staff, student):
    c = _complaint(student, status="In Progress", assigned=staff)
    with pytest.raises(TransitionInputError):
        apply_transition(c, "resolve", actor=staff, remarks="done")
    with pytest.raises(TransitionInputError):
        apply_transition(c, "resolve", actor=staff, after_photo_path="/a.jpg")


def test_allowed_events_by_role():
    assert allowed_events("Open", "Admin") == ["assign"]
    assert allowed_events("Resolved", "Admin") == ["verify", "reject"]
    assert allowed_events("Assigned", "Staff") == ["start"]
    assert allowed_events("Closed") == []


# ---------------------------------------------------------------------------
# Through the API
# ---------------------------------------------------------------------------
def _poor_complaint_via_api(as_student):
    make_site("DR-01")
    resp = as_student.post("/api/v1/logs", data=log_payload(flags=POOR), content_type="multipart/form-data")
    assert resp.status_code == 201, resp.json
    return resp.json["complaint"]["complaint_id"]


def test_api_lifecycle_and_409(app, as_student, as_admin, as_staff, staff, outbox):
    cid = _poor_complaint_via_api(as_student)
    url = f"/api/v1/complaints/{cid}/transitions"

    bad = as_admin.post(url, data={"event": "verify"}, content_type="multipart/form-data")
    assert bad.status_code == 409

    r = as_admin.post(url, data={"event": "assign", "staff_id": staff.user_id}, content_type="multipart/form-data")
    assert r.status_code == 200 and r.json["status"] == "Assigned"
    assert any(m["to"] == staff.email_id for m in outbox)

    assert as_admin.post(url, data={"event": "start"}, content_type="multipart/form-data").status_code == 403
    assert (
        as_staff.post(url, data={"event": "start"}, content_type="multipart/form-data").json["status"] == "In Progress"
    )

    no_photo = as_staff.post(url, data={"event": "resolve", "remarks": "done"}, content_type="multipart/form-data")
    assert no_photo.status_code == 422

    import io

    r = as_staff.post(
        url,
        data={"event": "resolve", "remarks": "Cleared", "after_photo": (io.BytesIO(jpeg_bytes()), "after.jpg")},
        content_type="multipart/form-data",
    )
    assert r.status_code == 200 and r.json["status"] == "Resolved" and r.json["after_photo_path"]
    r = as_admin.post(url, data={"event": "verify"}, content_type="multipart/form-data")
    assert r.json["status"] == "Closed"
    assert [h["to_status"] for h in r.json["history"]] == ["Open", "Assigned", "In Progress", "Resolved", "Closed"]


def test_student_cannot_see_complaints(app, as_student):
    assert as_student.get("/api/v1/complaints").status_code == 403


def test_staff_only_sees_own(app, as_student, as_admin, as_staff, staff):
    cid = _poor_complaint_via_api(as_student)
    assert as_staff.get(f"/api/v1/complaints/{cid}").status_code == 404
    as_admin.post(
        f"/api/v1/complaints/{cid}/transitions",
        data={"event": "assign", "staff_id": staff.user_id},
        content_type="multipart/form-data",
    )
    assert as_staff.get(f"/api/v1/complaints/{cid}").status_code == 200
    assert [c["complaint_id"] for c in as_staff.get("/api/v1/complaints").json["items"]] == [cid]
