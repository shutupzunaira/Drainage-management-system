"""Auth, role access (403), site register + QR, reports, dashboard, demo seed."""

from datetime import date

import pytest

from app.extensions import db
from app.models import HealthLog, Site, User

from .conftest import POOR, ApiClient, log_payload, make_site, make_user


# ---------------------------------------------------------------- auth
def test_register_creates_student_and_logs_in(app, api):
    r = api.client.post(
        "/api/v1/auth/register",
        json={
            "name": "New Person",
            "email_id": "New@BMSIT.in",
            "password": "abc12345",
            "accept_privacy": True,
            "role": "Admin",
        },
    )
    assert r.status_code == 201
    assert r.json["user"]["role"] == "Student" and r.json["user"]["email_id"] == "new@bmsit.in"
    assert api.client.get("/api/v1/auth/me").status_code == 200


@pytest.mark.parametrize(
    "payload,field",
    [
        ({"email_id": "x@gmail.com"}, "email_id"),
        ({"password": "short1"}, "password"),
        ({"password": "nonumbers"}, "password"),
        ({"accept_privacy": False}, "accept_privacy"),
    ],
)
def test_register_validation(app, api, payload, field):
    body = {"name": "A B", "email_id": "a@bmsit.in", "password": "abc12345", "accept_privacy": True, **payload}
    r = api.client.post("/api/v1/auth/register", json=body)
    assert r.status_code == 422 and field in str(r.json["errors"])


def test_duplicate_email(app, api, student):
    r = api.client.post(
        "/api/v1/auth/register",
        json={"name": "A B", "email_id": student.email_id, "password": "abc12345", "accept_privacy": True},
    )
    assert r.status_code == 409


def test_login_wrong_password_and_inactive(app, api):
    make_user("Student", "s1@bmsit.in")
    assert api.login("s1@bmsit.in", "nope").status_code == 401
    make_user("Student", "s2@bmsit.in", active=False)
    assert api.login("s2@bmsit.in").status_code == 403


def test_refresh_and_logout(app, api, student):
    api.login(student.email_id)
    r = api.client.post("/api/v1/auth/refresh")
    assert r.status_code == 200 and r.json["user"]["email_id"] == student.email_id
    api.client.post("/api/v1/auth/logout")
    assert api.client.get("/api/v1/auth/me").status_code == 401


def test_deactivated_user_loses_access(app, as_student, student):
    student.is_active = False
    db.session.commit()
    assert as_student.get("/api/v1/auth/me").status_code == 401


def test_csrf_required_for_mutations(app, as_admin):
    as_admin.csrf = None
    make_site("DR-01")
    assert as_admin.patch("/api/v1/sites/DR-01", json={"site_name": "Renamed"}).status_code == 403


@pytest.mark.parametrize(
    "method,url",
    [
        ("get", "/api/v1/users"),
        ("post", "/api/v1/sites"),
        ("get", "/api/v1/dashboard/summary"),
        ("get", "/api/v1/reports/monthly?year=2026&month=1"),
        ("get", "/api/v1/complaints"),
        ("post", "/api/v1/admin/reset-demo"),
        ("get", "/api/v1/logs"),
    ],
)
def test_students_get_403(app, as_student, method, url):
    resp = getattr(as_student, method)(url, json={}) if method == "post" else as_student.get(url)
    assert resp.status_code == 403


def test_staff_cannot_manage_users_or_sites(app, as_staff):
    assert as_staff.get("/api/v1/users").status_code == 403
    assert as_staff.post("/api/v1/sites", json={}).status_code == 403


def test_admin_user_management(app, as_admin, admin):
    r = as_admin.post(
        "/api/v1/users", json={"name": "New Staff", "email_id": "ns@bmsit.in", "password": "abc12345", "role": "Staff"}
    )
    assert r.status_code == 201 and r.json["role"] == "Staff"
    uid = r.json["user_id"]
    assert as_admin.patch(f"/api/v1/users/{uid}", json={"is_active": False}).json["is_active"] is False
    assert as_admin.patch(f"/api/v1/users/{admin.user_id}", json={"role": "Student"}).status_code == 409
    assert as_admin.get("/api/v1/users?role=Staff").json["items"][0]["email_id"] == "ns@bmsit.in"


# ---------------------------------------------------------------- sites
def test_site_ids_generated_per_type_and_qr(app, as_admin):
    payload = {"site_name": "Canteen drain", "location": "Canteen", "latitude": 13.13, "longitude": 77.56}
    ids = [
        as_admin.post("/api/v1/sites", json={**payload, "site_type": t}).json["site_id"]
        for t in ("Open drain", "Storm water drain", "Manhole", "Pond")
    ]
    assert ids == ["DR-01", "DR-02", "MH-01", "PD-01"]
    site = db.session.get(Site, "DR-01")
    assert site.qr_code and site.qr_code.endswith(".png")
    assert as_admin.get("/api/v1/sites/next-id?site_type=Sump").json["site_id"] == "SP-01"

    png = as_admin.get("/api/v1/sites/DR-01/qr.png?download=1")
    assert png.status_code == 200 and png.data[:8] == b"\x89PNG\r\n\x1a\n"
    assert "attachment" in png.headers["Content-Disposition"]
    svg = as_admin.get("/api/v1/sites/DR-01/qr.svg")
    assert svg.mimetype == "image/svg+xml" and b"<svg" in svg.data
    detail = as_admin.get("/api/v1/sites/DR-01").json
    assert detail["log_url"] == "http://frontend.test/log/DR-01" and detail["needs_log"] is True


def test_next_id_skips_used_numbers(app, as_admin):
    make_site("DR-07")
    assert as_admin.get("/api/v1/sites/next-id?site_type=Open%20drain").json["site_id"] == "DR-08"


def test_site_validation_and_deactivation(app, as_admin, as_student):
    bad = as_admin.post("/api/v1/sites", json={"site_name": "X", "site_type": "Lake", "location": "", "latitude": 200})
    assert bad.status_code == 422
    make_site("DR-01")
    assert as_admin.patch("/api/v1/sites/DR-01", json={"is_active": False}).json["is_active"] is False
    assert as_student.get("/api/v1/sites/DR-01").status_code == 404
    assert as_student.get("/api/v1/sites").json["items"] == []
    assert len(as_admin.get("/api/v1/sites?include_inactive=true").json["items"]) == 1


# ---------------------------------------------------------------- reports
def test_monthly_report_repeat_spot_excludes_invalid_logs(app, as_student, as_admin, admin):
    make_site("DR-01")
    log_ids = []
    for _ in range(3):
        r = as_student.post("/api/v1/logs", data=log_payload(flags=POOR), content_type="multipart/form-data")
        log_ids.append(r.json["log"]["log_id"])
    today = date.today()
    url = f"/api/v1/reports/monthly?year={today.year}&month={today.month}"
    rep = as_admin.get(url).json
    assert rep["summary"]["logs"] == 3 and rep["summary"]["status_distribution"]["Poor"] == 3
    assert [s["site_id"] for s in rep["repeat_problem_spots"]] == ["DR-01"]

    as_admin.patch(f"/api/v1/logs/{log_ids[-1]}/validity", json={"is_valid": False})
    rep = as_admin.get(url).json
    assert rep["summary"]["logs"] == 2 and rep["repeat_problem_spots"] == []

    csv = as_admin.get(url.replace("monthly?", "monthly.csv?"))
    assert csv.mimetype == "text/csv" and b"site_id,site_name" in csv.data and b"DR-01" in csv.data
    assert b"staff" not in csv.data.lower().split(b"site_id")[1]  # no per-staff ranking


def test_dashboard_summary(app, as_admin, as_student):
    make_site("DR-01")
    make_site("MH-01", "Manhole")
    as_student.post("/api/v1/logs", data=log_payload(flags=POOR), content_type="multipart/form-data")
    d = as_admin.get("/api/v1/dashboard/summary").json
    assert d["kpis"]["total_sites"] == 2 and d["kpis"]["poor"] == 1 and d["kpis"]["unlogged"] == 1
    assert d["kpis"]["open_complaints"] == 1 and len(d["logs_per_day"]) == 30 and len(d["score_trend"]) == 12


def test_public_endpoints(app, api):
    make_site("DR-01")
    assert api.get("/api/v1/health").json["status"] == "ok"
    assert api.get("/api/v1/public/stats").json["sites_monitored"] == 1
    cfg = api.get("/api/v1/public/config").json
    assert cfg["college_email_domains"] == ["bmsit.in"] and len(cfg["score_rule"]) == 8


# ---------------------------------------------------------------- seed
def test_demo_seed_and_reset(app, as_admin):
    r = as_admin.post("/api/v1/admin/reset-demo")
    assert r.status_code == 200
    from app.models import Complaint

    statuses = {c.status for c in Complaint.query.all()}
    assert statuses == {"Open", "Assigned", "In Progress", "Escalated", "Resolved", "Reopened", "Closed"}
    assert User.query.count() == 8 and Site.query.count() == 12 and 50 <= HealthLog.query.count() <= 70
    fresh = ApiClient(app)
    assert fresh.login("admin@bmsit.in", "Demo@123").status_code == 200


def test_reset_disabled(app, as_admin):
    app.config["ALLOW_DEMO_RESET"] = False
    assert as_admin.post("/api/v1/admin/reset-demo").status_code == 403


def test_login_rate_limit(monkeypatch, tmp_path):
    from app import create_app

    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    rl_app = create_app("development")
    rl_app.config["UPLOAD_DIR"] = str(tmp_path)
    with rl_app.app_context():
        db.create_all()
        client = rl_app.test_client()
        codes = [
            client.post("/api/v1/auth/login", json={"email_id": "a@bmsit.in", "password": "x"}).status_code
            for _ in range(11)
        ]
        assert codes[:10] == [401] * 10 and codes[10] == 429
        db.drop_all()


def test_session_endpoint_never_401(app, api, student):
    anon = api.client.get("/api/v1/auth/session")
    assert anon.status_code == 200 and anon.json["user"] is None
    api.login(student.email_id)
    assert api.client.get("/api/v1/auth/session").json["user"]["email_id"] == student.email_id
    # Expired access token is renewed from the refresh cookie.
    api.client.delete_cookie("access_token_cookie", path="/api/")
    resp = api.client.get("/api/v1/auth/session")
    assert resp.json["user"]["email_id"] == student.email_id
    assert "access_token_cookie" in resp.headers.get("Set-Cookie", "")
