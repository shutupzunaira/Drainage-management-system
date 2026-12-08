"""Log submission: scoring, complaints, duplicates, invalid site, photos, rollback, moderation."""

import io
import os
import random

import pytest

from app.extensions import db
from app.models import Complaint, EmailQueue, HealthLog, Notification, Site

from .conftest import GOOD, POOR, log_payload, make_site, make_user


def _uploads(app):
    root = app.config["UPLOAD_DIR"]
    files = []
    for dirpath, _, names in os.walk(root):
        files += [os.path.join(dirpath, n) for n in names]
    return files


def submit(client, **kw):
    return client.post("/api/v1/logs", data=log_payload(**kw), content_type="multipart/form-data")


def test_good_log_updates_site_without_complaint(app, as_student, admin, outbox):
    make_site("DR-01")
    r = submit(as_student)
    assert r.status_code == 201, r.json
    assert r.json["log"]["health_score"] == 10 and r.json["log"]["status"] == "Good"
    assert r.json["complaint"] is None
    assert db.session.get(Site, "DR-01").current_status == "Good"
    assert Complaint.query.count() == 0 and outbox == []


def test_moderate_log(app, as_student):
    make_site("DR-01")
    r = submit(as_student, flags={**GOOD, "blockage": "true"})
    assert r.json["log"]["health_score"] == 7 and r.json["log"]["status"] == "Moderate"
    assert [d["key"] for d in r.json["deductions"]] == ["blockage"]


def test_poor_log_raises_complaint_and_emails_admins(app, as_student, admin, outbox):
    make_user("Admin", "admin2@bmsit.in")
    make_site("DR-01")
    r = submit(as_student, flags=POOR)
    assert r.status_code == 201
    body = r.json
    assert body["log"]["status"] == "Poor" and body["complaint_created"] is True
    c = db.session.get(Complaint, body["complaint"]["complaint_id"])
    assert c.status == "Open" and (c.due_at - c.created_at).total_seconds() == 48 * 3600
    assert c.history[0].from_status is None and c.history[0].to_status == "Open"
    assert {m["to"] for m in outbox} == {"admin@bmsit.in", "admin2@bmsit.in"}
    assert all(row.sent for row in EmailQueue.query.all())
    assert Notification.query.filter_by(user_id=admin.user_id).count() == 1


def test_no_duplicate_complaint_while_open(app, as_student, admin, outbox):
    make_site("DR-01")
    first = submit(as_student, flags=POOR).json
    second = submit(as_student, flags=POOR).json
    assert second["complaint_created"] is False
    assert second["complaint"]["complaint_id"] == first["complaint"]["complaint_id"]
    assert Complaint.query.count() == 1
    assert HealthLog.query.filter_by(complaint_id=first["complaint"]["complaint_id"]).count() == 2
    assert len(outbox) == 1  # no second "new complaint" email


def test_new_complaint_after_previous_closed(app, as_student, admin):
    make_site("DR-01")
    first = submit(as_student, flags=POOR).json["complaint"]["complaint_id"]
    c = db.session.get(Complaint, first)
    c.status = "Closed"
    db.session.commit()
    second = submit(as_student, flags=POOR).json
    assert second["complaint_created"] is True and second["complaint"]["complaint_id"] != first


@pytest.mark.parametrize("site_id", ["XX-99", "DR-55"])
def test_unknown_site_saves_nothing(app, as_student, site_id):
    r = submit(as_student, site_id=site_id)
    assert r.status_code == 404 and r.json["error"] == "invalid_site"
    assert HealthLog.query.count() == 0 and _uploads(app) == []


def test_deactivated_site_rejected(app, as_student):
    make_site("MH-01", "Manhole", active=False)
    r = submit(as_student, site_id="MH-01")
    assert r.status_code == 404 and HealthLog.query.count() == 0


def test_required_fields(app, as_student):
    make_site("DR-01")
    data = log_payload()
    del data["smell"]
    data["ph_value"] = "15"
    r = as_student.post("/api/v1/logs", data=data, content_type="multipart/form-data")
    assert r.status_code == 422
    assert "smell" in str(r.json) and "ph_value" in str(r.json)

    data = {"site_id": "DR-01", **GOOD}  # no photo
    r = as_student.post("/api/v1/logs", data=data, content_type="multipart/form-data")
    assert r.status_code == 422 and "photo" in str(r.json)


def test_photo_over_5mb_rejected(app, as_student):
    make_site("DR-01")
    big = b"\xff\xd8\xff" + os.urandom(5 * 1024 * 1024 + 10)
    r = submit(as_student, photo=big)
    assert r.status_code == 422 and "5 MB" in r.json["message"]
    assert HealthLog.query.count() == 0


def test_non_image_rejected(app, as_student):
    make_site("DR-01")
    r = submit(as_student, photo=b"%PDF-1.4 definitely not an image")
    assert r.status_code == 422 and r.json["error"] == "invalid_photo"
    assert HealthLog.query.count() == 0 and _uploads(app) == []


def test_photo_is_compressed_below_1mb(app, as_student):
    make_site("DR-01")
    rng = random.Random(1)
    from PIL import Image

    img = Image.frombytes("RGB", (2400, 1800), bytes(rng.getrandbits(8) for _ in range(2400 * 1800 * 3)))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    raw = buf.getvalue()
    if len(raw) > 5 * 1024 * 1024:  # keep under the 5 MB input limit but still noisy
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=95)
        raw = buf.getvalue()
    assert len(raw) > 1024 * 1024
    r = submit(as_student, photo=raw)
    assert r.status_code == 201, r.json
    files = _uploads(app)
    assert len(files) == 1 and os.path.getsize(files[0]) < 1024 * 1024
    with Image.open(files[0]) as stored:
        assert max(stored.size) <= 1600 and stored.format == "JPEG"


def test_rollback_on_failure_deletes_photo(app, as_student, admin, monkeypatch):
    make_site("DR-01")

    def boom(*_a, **_k):
        raise RuntimeError("database went away")

    monkeypatch.setattr("app.services.log_service.notify_new_complaint", boom)
    with pytest.raises(RuntimeError):
        submit(as_student, flags=POOR)
    db.session.rollback()
    assert HealthLog.query.count() == 0
    assert Complaint.query.count() == 0
    assert db.session.get(Site, "DR-01").current_status is None
    assert _uploads(app) == []


def test_login_required(app, api):
    make_site("DR-01")
    assert api.post("/api/v1/logs", data=log_payload(), content_type="multipart/form-data").status_code == 401


def test_offline_observed_at(app, as_student):
    from datetime import timedelta

    from app.utils.time import utcnow

    make_site("DR-01")
    when = (utcnow() - timedelta(hours=3)).isoformat() + "Z"
    r = submit(as_student, observed_at=when)
    assert r.status_code == 201 and r.json["log"]["date_time"] == when
    too_old = (utcnow() - timedelta(days=30)).isoformat() + "Z"
    assert submit(as_student, observed_at=too_old).status_code == 422


def test_my_logs_and_streak(app, as_student):
    make_site("DR-01")
    submit(as_student)
    r = as_student.get("/api/v1/logs/mine").json
    assert r["stats"]["total"] == 1 and r["stats"]["streak_days"] == 1 and len(r["items"]) == 1


def test_admin_invalidates_log_and_site_status_recomputed(app, as_student, as_admin):
    make_site("DR-01")
    good = submit(as_student).json["log"]
    poor = submit(as_student, flags={**GOOD, "blockage": "true"}).json["log"]  # Moderate, newest
    assert db.session.get(Site, "DR-01").current_status == "Moderate"
    r = as_admin.patch(f"/api/v1/logs/{poor['log_id']}/validity", json={"is_valid": False, "reason": "Duplicate"})
    assert r.status_code == 200 and r.json["site_status"] == "Good"
    assert good["log_id"] != poor["log_id"]
    # students no longer see the invalid log in history
    hist = as_student.get("/api/v1/sites/DR-01/logs").json["logs"]
    assert [log["log_id"] for log in hist] == [good["log_id"]]


def test_only_admin_moderates(app, as_student):
    make_site("DR-01")
    log = submit(as_student).json["log"]
    assert as_student.patch(f"/api/v1/logs/{log['log_id']}/validity", json={"is_valid": False}).status_code == 403
    assert as_student.delete(f"/api/v1/logs/{log['log_id']}/photo").status_code == 403


def test_admin_removes_photo(app, as_student, as_admin):
    make_site("DR-01")
    log = submit(as_student).json["log"]
    assert len(_uploads(app)) == 1
    r = as_admin.delete(f"/api/v1/logs/{log['log_id']}/photo")
    assert r.status_code == 200 and r.json["log"]["photo_path"] is None
    assert _uploads(app) == []
