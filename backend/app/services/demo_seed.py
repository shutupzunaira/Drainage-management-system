"""Demo data: users, ~12 sites, ~60 logs over 2 months, complaints in every state.

Deterministic (fixed RNG seed) so the review demo is always the same story.
Used by `seed.py` and the admin "Reset demo data" button.
"""

from __future__ import annotations

import io
import random
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from flask import current_app
from PIL import Image, ImageDraw, ImageFont

from ..extensions import db
from ..models import (
    Complaint,
    ComplaintHistory,
    EmailQueue,
    HealthLog,
    Notification,
    Site,
    User,
)
from ..utils.time import utcnow
from .health_score import compute_health_score
from .qr import qr_png
from .storage import get_storage

DEMO_PASSWORD = "Demo@123"

SITES = [
    # site_id, name, type, location, lat offset, lng offset
    (
        "DR-01",
        "Main Gate Storm Drain",
        "Storm water drain",
        "Along the main gate road, near security cabin",
        0.0009,
        -0.0011,
    ),
    ("DR-02", "Canteen Open Drain", "Open drain", "Behind the central canteen kitchen", -0.0004, 0.0006),
    ("DR-03", "Workshop Storm Drain", "Storm water drain", "Mechanical workshop service lane", -0.0012, -0.0007),
    ("DR-04", "Library Side Drain", "Open drain", "East side of the central library", 0.0003, 0.0010),
    ("MH-01", "Boys Hostel Manhole", "Manhole", "Boys hostel block A, rear courtyard", -0.0016, 0.0013),
    ("MH-02", "Admin Block Manhole", "Manhole", "Front lawn of the administrative block", 0.0006, -0.0003),
    ("MH-03", "Rear Gate Manhole", "Manhole", "Rear gate, near the bus bay", -0.0019, -0.0015),
    ("SP-01", "Girls Hostel Sump", "Sump", "Girls hostel, pump room", 0.0015, 0.0016),
    ("SP-02", "Academic Block Sump", "Sump", "Basement utility area, CSE block", 0.0001, 0.0002),
    ("RW-01", "Sports Ground Rainwater Pit", "Rainwater pit", "North end of the sports ground", 0.0020, -0.0004),
    ("RW-02", "Parking Lot Rainwater Pit", "Rainwater pit", "Two-wheeler parking, row C", -0.0007, -0.0018),
    ("PD-01", "Campus Pond", "Pond", "Garden pond beside the amphitheatre", 0.0011, 0.0004),
]

STAFF = [("Ravi Kumar", "staff1"), ("Manjunath S", "staff2")]
STUDENTS = [
    ("Ananya Rao", "student1", "CSE"),
    ("Karthik Gowda", "student2", "ECE"),
    ("Meera Iyer", "student3", "ISE"),
    ("Rahul Shetty", "student4", "ME"),
    ("Fathima Noor", "student5", "CIVIL"),
]


@dataclass
class _Ctx:
    rng: random.Random
    now: datetime
    admin: User
    staff: list[User]
    students: list[User]
    photos: dict[str, str] = field(default_factory=dict)
    after_photo: str | None = None


# ---------------------------------------------------------------------------
# Placeholder images
# ---------------------------------------------------------------------------
def _placeholder(site_id: str, caption: str, colour: tuple[int, int, int]) -> bytes:
    w, h = 960, 720
    img = Image.new("RGB", (w, h), (4, 17, 31))
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        draw.line(
            [(0, y), (w, y)],
            fill=(
                int(4 + (colour[0] - 4) * t * 0.6),
                int(17 + (colour[1] - 17) * t * 0.6),
                int(31 + (colour[2] - 31) * t * 0.6),
            ),
        )
    for i in range(7):
        r = 80 + i * 70
        draw.ellipse([w / 2 - r, h / 2 - r * 0.45, w / 2 + r, h / 2 + r * 0.45], outline=(103, 232, 249), width=2)
    try:
        big = ImageFont.load_default(size=120)
        small = ImageFont.load_default(size=34)
    except TypeError:  # very old Pillow
        big = small = ImageFont.load_default()
    draw.text((w / 2, h / 2 - 20), site_id, font=big, fill=(255, 255, 255), anchor="mm")
    draw.text((w / 2, h / 2 + 90), caption, font=small, fill=(207, 250, 254), anchor="mm")
    draw.text((24, h - 40), "AquaTrace demo photo", font=small, fill=(103, 232, 249))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=70)
    return buf.getvalue()


def _site_photo(ctx: _Ctx, site: Site) -> str:
    if site.site_id not in ctx.photos:
        ctx.photos[site.site_id] = get_storage().save(
            _placeholder(site.site_id, site.site_name, (14, 116, 144)), "logs"
        )
    return ctx.photos[site.site_id]


def _after_photo(ctx: _Ctx) -> str:
    if ctx.after_photo is None:
        ctx.after_photo = get_storage().save(_placeholder("FIXED", "After maintenance", (5, 150, 105)), "after")
    return ctx.after_photo


# ---------------------------------------------------------------------------
# Builders
# ---------------------------------------------------------------------------
PROBLEMS = ("blockage", "larvae", "stagnation", "smell", "floating_waste", "colour_abnormal")


def _flags_for(rng: random.Random, target: str) -> dict:
    """Random checklist that lands in the requested status band."""
    for _ in range(500):
        flags = {p: False for p in PROBLEMS}
        weight = {"Good": 0.08, "Moderate": 0.3, "Poor": 0.6}[target]
        for p in PROBLEMS:
            flags[p] = rng.random() < weight
        ph = (
            round(rng.uniform(6.8, 8.2), 1)
            if rng.random() > weight
            else round(rng.choice([rng.uniform(5.2, 6.4), rng.uniform(8.6, 9.6)]), 1)
        )
        turbidity = rng.choices(["Clear", "Slightly turbid", "Very turbid"], weights=[1 - weight, 0.5, weight])[0]
        res = compute_health_score(ph_value=ph, turbidity=turbidity, **flags)
        if res.status == target:
            return {**flags, "ph_value": ph, "turbidity": turbidity, "_score": res}
    raise RuntimeError("could not generate flags")


REMARKS = {
    "Good": ["Water flowing freely.", "Clean, no issues.", None, None, "Looks fine after the rain."],
    "Moderate": ["Some plastic near the grating.", "Slight smell.", "Slow flow, keep an eye.", None],
    "Poor": [
        "Completely blocked, water overflowing.",
        "Larvae visible, strong smell.",
        "Garbage choking the drain.",
        "Stagnant for days.",
    ],
}


def _add_log(ctx: _Ctx, site: Site, when: datetime, target: str, user: User | None = None) -> HealthLog:
    data = _flags_for(ctx.rng, target)
    res = data.pop("_score")
    log = HealthLog(
        site_id=site.site_id,
        user_id=(user or ctx.rng.choice(ctx.students + ctx.staff[:1])).user_id,
        date_time=when.replace(microsecond=0),
        photo_path=_site_photo(ctx, site),
        remarks=ctx.rng.choice(REMARKS[target]),
        health_score=res.score,
        status=res.status,
        is_valid=True,
        **data,
    )
    db.session.add(log)
    db.session.flush()
    return log


def _hist(c: Complaint, frm: str | None, to: str, by: User | None, when: datetime, remarks: str | None = None):
    db.session.add(
        ComplaintHistory(
            complaint_id=c.complaint_id,
            from_status=frm,
            to_status=to,
            changed_by=by.user_id if by else None,
            remarks=remarks,
            changed_at=when.replace(microsecond=0),
        )
    )
    c.status = to


def _open_complaint(log: HealthLog, created: datetime) -> Complaint:
    sla = current_app.config["COMPLAINT_SLA_HOURS"]
    c = Complaint(
        site_id=log.site_id,
        log_id=log.log_id,
        status="Open",
        created_at=created.replace(microsecond=0),
        due_at=(created + timedelta(hours=sla)).replace(microsecond=0),
    )
    db.session.add(c)
    db.session.flush()
    _hist(c, None, "Open", None, created, f"Site marked Poor (score {log.health_score}).")
    log.complaint_id = c.complaint_id
    return c


def _play(ctx: _Ctx, c: Complaint, script: list[tuple]) -> None:
    """Apply a scripted lifecycle: (event, hours_after_creation, extra)."""
    sla = current_app.config["COMPLAINT_SLA_HOURS"]
    staff = ctx.staff[c.complaint_id % len(ctx.staff)]
    for event, hours, *extra in script:
        when = c.created_at + timedelta(hours=hours)
        if when > ctx.now:
            break
        note = extra[0] if extra else None
        if event == "assign":
            c.assigned_to = staff.user_id
            _hist(c, c.status, "Assigned", ctx.admin, when, note)
        elif event == "start":
            _hist(c, c.status, "In Progress", staff, when, note)
        elif event == "escalate":
            c.escalated_at = when
            _hist(c, c.status, "Escalated", None, when, "Not resolved within 48 hours.")
        elif event == "reassign":
            staff = ctx.staff[(c.complaint_id + 1) % len(ctx.staff)]
            c.assigned_to = staff.user_id
            c.due_at = when + timedelta(hours=sla)
            _hist(c, c.status, "Assigned", ctx.admin, when, note or "Reassigned after escalation.")
        elif event == "resolve":
            c.resolved_at = when
            c.after_photo_path = _after_photo(ctx)
            c.remarks = note or "Cleared the blockage and removed waste."
            _hist(c, c.status, "Resolved", staff, when, c.remarks)
        elif event == "reject":
            c.resolved_at = None
            c.remarks = note or "Still smelling; please flush the line again."
            _hist(c, c.status, "Reopened", ctx.admin, when, c.remarks)
        elif event == "restart":
            _hist(c, c.status, "In Progress", staff, when, note)
        elif event == "verify":
            c.closed_at = when
            _hist(c, c.status, "Closed", ctx.admin, when, note or "Verified on site.")


FULL_CYCLE = [("assign", 2), ("start", 6), ("resolve", 26), ("verify", 34)]
LATE_CYCLE = [("assign", 3), ("escalate", 49), ("reassign", 52), ("start", 55), ("resolve", 70), ("verify", 80)]
REJECT_CYCLE = [
    ("assign", 2),
    ("start", 5),
    ("resolve", 20),
    ("reject", 24),
    ("restart", 28),
    ("resolve", 40),
    ("verify", 46),
]


# ---------------------------------------------------------------------------
# Main entry points
# ---------------------------------------------------------------------------
def wipe_all() -> None:
    storage = get_storage()
    urls = {
        row[0] for row in db.session.query(HealthLog.photo_path).filter(HealthLog.photo_path.isnot(None)).distinct()
    }
    urls |= {
        row[0]
        for row in db.session.query(Complaint.after_photo_path)
        .filter(Complaint.after_photo_path.isnot(None))
        .distinct()
    }
    urls |= {row[0] for row in db.session.query(Site.qr_code).filter(Site.qr_code.isnot(None))}
    Notification.query.delete()
    EmailQueue.query.delete()
    ComplaintHistory.query.delete()
    HealthLog.query.update({HealthLog.complaint_id: None})
    Complaint.query.delete()
    HealthLog.query.delete()
    Site.query.delete()
    User.query.delete()
    db.session.commit()
    with ThreadPoolExecutor(max_workers=8) as pool:  # Cloudinary deletes are network calls
        list(pool.map(storage.delete, urls))


def seed_demo_data() -> dict:
    from ..auth.routes import hash_password

    domain = current_app.config["COLLEGE_EMAIL_DOMAINS"][0]
    now = utcnow()
    pw = hash_password(DEMO_PASSWORD)
    created = now - timedelta(days=75)

    admin = User(
        name="Facility In-charge",
        email_id=f"admin@{domain}",
        password_hash=pw,
        role="Admin",
        department="Estate Office",
        is_active=True,
        created_at=created,
    )
    staff = [
        User(
            name=n,
            email_id=f"{e}@{domain}",
            password_hash=pw,
            role="Staff",
            department="Maintenance",
            is_active=True,
            created_at=created,
        )
        for n, e in STAFF
    ]
    students = [
        User(
            name=n,
            email_id=f"{e}@{domain}",
            password_hash=pw,
            role="Student",
            department=d,
            is_active=True,
            created_at=created,
        )
        for n, e, d in STUDENTS
    ]
    db.session.add_all([admin, *staff, *students])
    db.session.flush()

    lat0 = current_app.config["MAP_CENTER_LAT"]
    lng0 = current_app.config["MAP_CENTER_LNG"]
    sites: dict[str, Site] = {}
    for sid, name, stype, loc, dlat, dlng in SITES:
        site = Site(
            site_id=sid,
            site_name=name,
            site_type=stype,
            location=loc,
            latitude=round(lat0 + dlat, 6),
            longitude=round(lng0 + dlng, 6),
            is_active=True,
            created_at=created,
        )
        db.session.add(site)
        sites[sid] = site
    db.session.flush()
    ctx = _Ctx(rng=random.Random(2026), now=now, admin=admin, staff=staff, students=students)

    # Generate every QR and placeholder photo, then upload them in parallel so a reset
    # stays well inside proxy timeouts even with Cloudinary.
    storage = get_storage()
    jobs: list[tuple[str, str | None, bytes, str, str]] = []
    for sid, site in sites.items():
        jobs.append(("qr", sid, qr_png(sid), "qr", "png"))
        jobs.append(("photo", sid, _placeholder(sid, site.site_name, (14, 116, 144)), "logs", "jpg"))
    jobs.append(("after", None, _placeholder("FIXED", "After maintenance", (5, 150, 105)), "after", "jpg"))
    with ThreadPoolExecutor(max_workers=8) as pool:
        urls = list(pool.map(lambda j: storage.save(j[2], j[3], ext=j[4]), jobs))
    for (kind, sid, *_), url in zip(jobs, urls, strict=True):
        if kind == "qr":
            sites[sid].qr_code = url
        elif kind == "photo":
            ctx.photos[sid] = url
        else:
            ctx.after_photo = url
    rng = ctx.rng

    # --- History: days 60 → 12 ago, every complaint completes its cycle -------
    bias = {
        "DR-01": [0.6, 0.3, 0.1],
        "DR-02": [0.25, 0.35, 0.4],
        "DR-03": [0.5, 0.3, 0.2],
        "DR-04": [0.8, 0.2, 0.0],
        "MH-01": [0.4, 0.35, 0.25],
        "MH-02": [0.85, 0.15, 0.0],
        "MH-03": [0.5, 0.3, 0.2],
        "SP-01": [0.6, 0.3, 0.1],
        "SP-02": [0.7, 0.3, 0.0],
        "RW-01": [0.55, 0.3, 0.15],
        "RW-02": [0.6, 0.3, 0.1],
        "PD-01": [0.45, 0.35, 0.2],
    }
    history_events = []
    for sid in sites:
        for _ in range(3 if sid not in ("DR-02", "MH-01") else 4):
            days_ago = rng.uniform(12, 60)
            history_events.append((now - timedelta(days=days_ago, hours=rng.randint(0, 8)), sid))
    history_events.sort()
    open_until: dict[str, tuple[Complaint, datetime]] = {}
    for when, sid in history_events:
        target = rng.choices(["Good", "Moderate", "Poor"], weights=bias[sid])[0]
        log = _add_log(ctx, sites[sid], when, target)
        if target != "Poor":
            continue
        current = open_until.get(sid)
        if current and current[1] > when:
            log.complaint_id = current[0].complaint_id
            continue
        c = _open_complaint(log, when)
        script = rng.choices([FULL_CYCLE, LATE_CYCLE, REJECT_CYCLE], weights=[0.6, 0.25, 0.15])[0]
        _play(ctx, c, script)
        open_until[sid] = (c, c.created_at + timedelta(hours=script[-1][1]))

    # --- The current picture (last 7 days): one complaint in every state -----
    H = timedelta(hours=1)
    D = timedelta(days=1)

    # Repeat problem spot: DR-02 — a closed complaint and a fresh one in progress, 3+ Poor logs.
    c1_log = _add_log(ctx, sites["DR-02"], now - 6 * D, "Poor")
    c1 = _open_complaint(c1_log, c1_log.date_time)
    _play(ctx, c1, FULL_CYCLE)
    _add_log(ctx, sites["DR-02"], now - 3 * D, "Moderate")
    c2_log = _add_log(ctx, sites["DR-02"], now - 30 * H, "Poor")
    c2 = _open_complaint(c2_log, c2_log.date_time)
    _play(ctx, c2, [("assign", 1), ("start", 4)])  # In Progress
    linked = _add_log(ctx, sites["DR-02"], now - 8 * H, "Poor")
    linked.complaint_id = c2.complaint_id

    # Open (unassigned, fresh)
    o_log = _add_log(ctx, sites["MH-03"], now - 5 * H, "Poor")
    _open_complaint(o_log, o_log.date_time)

    # Assigned
    a_log = _add_log(ctx, sites["PD-01"], now - 20 * H, "Poor")
    a = _open_complaint(a_log, a_log.date_time)
    _play(ctx, a, [("assign", 2)])

    # Escalated (assigned, never finished, past 48h)
    _add_log(ctx, sites["MH-01"], now - 5 * D, "Moderate")
    e_log = _add_log(ctx, sites["MH-01"], now - 3 * D - 4 * H, "Poor")
    e = _open_complaint(e_log, e_log.date_time)
    _play(ctx, e, [("assign", 3), ("start", 10), ("escalate", 49)])

    # Resolved, awaiting verification
    r_log = _add_log(ctx, sites["RW-01"], now - 2 * D, "Poor")
    r = _open_complaint(r_log, r_log.date_time)
    _play(ctx, r, [("assign", 1), ("start", 3), ("resolve", 30, "Pit desilted and inlet cleared.")])

    # Reopened
    _add_log(ctx, sites["DR-03"], now - 6 * D, "Moderate")
    rr_log = _add_log(ctx, sites["DR-03"], now - 4 * D, "Poor")
    rr = _open_complaint(rr_log, rr_log.date_time)
    _play(
        ctx, rr, [("assign", 2), ("start", 6), ("resolve", 40), ("reject", 60, "Water still stagnant at the outlet.")]
    )

    # Healthy recent logs so the dashboard has fresh data; SP-02 & MH-02 are left to "Needs a log".
    for sid, days in (("DR-01", 1), ("DR-04", 2), ("SP-01", 3), ("RW-02", 4), ("DR-01", 5), ("DR-04", 6)):
        _add_log(ctx, sites[sid], now - days * D - rng.randint(1, 6) * H, rng.choice(["Good", "Good", "Moderate"]))
    # A few logs by student1 to show a streak on the student home.
    for d in range(0, 4):
        _add_log(ctx, sites["SP-01"] if d % 2 else sites["DR-04"], now - d * D - 2 * H, "Good", user=students[0])

    db.session.flush()
    for site in sites.values():
        latest = (
            HealthLog.query.filter_by(site_id=site.site_id, is_valid=True).order_by(HealthLog.date_time.desc()).first()
        )
        site.current_status = latest.status if latest else None

    # A couple of welcome notifications.
    for user in [admin, *staff]:
        db.session.add(
            Notification(
                user_id=user.user_id,
                title="Welcome to AquaTrace",
                body="Demo data is loaded. Explore the dashboard, board and map.",
                link="/app",
                kind="info",
                created_at=now,
            )
        )
    db.session.commit()

    counts = {
        "users": User.query.count(),
        "sites": Site.query.count(),
        "logs": HealthLog.query.count(),
        "complaints": Complaint.query.count(),
    }
    return {
        "counts": counts,
        "password": DEMO_PASSWORD,
        "accounts": [u.email_id for u in [admin, *staff, *students]],
    }


def reset_demo_data() -> dict:
    wipe_all()
    return seed_demo_data()
