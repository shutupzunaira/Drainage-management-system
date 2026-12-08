from __future__ import annotations

import io
from datetime import timedelta

import pytest
from PIL import Image

from app import create_app
from app.auth.routes import hash_password
from app.extensions import db
from app.models import Site, User
from app.utils.time import utcnow

PASSWORD = "Passw0rd!"


@pytest.fixture()
def app(tmp_path):
    app = create_app("testing")
    app.config["UPLOAD_DIR"] = str(tmp_path / "uploads")
    app.extensions.pop("aquatrace_storage", None)
    with app.app_context():
        db.create_all()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def outbox(app):
    app.extensions["outbox"] = []
    return app.extensions["outbox"]


class ApiClient:
    """Test client that remembers the CSRF token, like the real frontend."""

    def __init__(self, app):
        self.client = app.test_client()
        self.csrf = None

    def login(self, email, password=PASSWORD):
        resp = self.client.post("/api/v1/auth/login", json={"email_id": email, "password": password})
        if resp.status_code == 200:
            self.csrf = resp.json["csrf"]["access"]
        return resp

    def _headers(self, kwargs):
        headers = kwargs.pop("headers", {}) or {}
        if self.csrf:
            headers.setdefault("X-CSRF-TOKEN", self.csrf)
        return headers

    def get(self, url, **kw):
        return self.client.get(url, **kw)

    def post(self, url, **kw):
        return self.client.post(url, headers=self._headers(kw), **kw)

    def patch(self, url, **kw):
        return self.client.patch(url, headers=self._headers(kw), **kw)

    def delete(self, url, **kw):
        return self.client.delete(url, headers=self._headers(kw), **kw)


def make_user(role="Student", email=None, name=None, active=True):
    email = email or f"{role.lower()}{User.query.count() + 1}@bmsit.in"
    user = User(
        name=name or f"{role} User",
        email_id=email,
        password_hash=hash_password(PASSWORD),
        role=role,
        is_active=active,
        created_at=utcnow(),
    )
    db.session.add(user)
    db.session.commit()
    return user


def make_site(site_id="DR-01", site_type="Open drain", active=True):
    site = Site(
        site_id=site_id,
        site_name=f"Site {site_id}",
        site_type=site_type,
        location="Near the canteen",
        latitude=13.1335,
        longitude=77.568,
        is_active=active,
        created_at=utcnow() - timedelta(days=30),
    )
    db.session.add(site)
    db.session.commit()
    return site


def jpeg_bytes(size=(800, 600), colour=(30, 120, 160)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, colour).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


GOOD = {
    "colour_abnormal": "false",
    "smell": "false",
    "floating_waste": "false",
    "blockage": "false",
    "stagnation": "false",
    "larvae": "false",
    "ph_value": "7.2",
    "turbidity": "Clear",
}
POOR = {**GOOD, "blockage": "true", "larvae": "true", "stagnation": "true"}  # 10-3-3-2 = 2


def log_payload(site_id="DR-01", flags=None, photo=None, **extra):
    data = {"site_id": site_id, **(flags or GOOD), **extra}
    data["photo"] = (io.BytesIO(photo if photo is not None else jpeg_bytes()), "site.jpg", "image/jpeg")
    return data


@pytest.fixture()
def api(app):
    return ApiClient(app)


@pytest.fixture()
def admin(app):
    return make_user("Admin", "admin@bmsit.in", "Facility In-charge")


@pytest.fixture()
def staff(app):
    return make_user("Staff", "staff@bmsit.in", "Ravi Kumar")


@pytest.fixture()
def student(app):
    return make_user("Student", "student@bmsit.in", "Ananya Rao")


@pytest.fixture()
def as_admin(app, admin):
    c = ApiClient(app)
    assert c.login(admin.email_id).status_code == 200
    return c


@pytest.fixture()
def as_staff(app, staff):
    c = ApiClient(app)
    assert c.login(staff.email_id).status_code == 200
    return c


@pytest.fixture()
def as_student(app, student):
    c = ApiClient(app)
    assert c.login(student.email_id).status_code == 200
    return c
