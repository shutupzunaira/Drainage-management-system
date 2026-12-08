"""Admin dashboard summary (KPIs + chart series)."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import timedelta

from flask import current_app
from flask_smorest import Blueprint

from ..models import CLOSED_COMPLAINT_STATUSES, COMPLAINT_STATUSES, Complaint, HealthLog, Site
from ..utils.auth import roles_required
from ..utils.localtime import local_date, local_midnight_utc
from ..utils.time import utcnow

blp = Blueprint("dashboard", __name__, url_prefix="/api/v1/dashboard", description="Admin dashboard")


def avg_resolution_hours(complaints) -> float | None:
    durations = [
        (c.resolved_at - c.created_at).total_seconds() / 3600
        for c in complaints
        if c.resolved_at is not None and c.created_at is not None
    ]
    return round(sum(durations) / len(durations), 1) if durations else None


@blp.route("/summary", methods=["GET"])
@roles_required("Admin")
def summary():
    now = utcnow()
    today = local_date(now)
    sites = Site.query.filter_by(is_active=True).all()
    status_counts = Counter(s.current_status or "Unlogged" for s in sites)

    # Logs over the last 30 local days.
    start_30 = local_midnight_utc(today - timedelta(days=29))
    logs_30 = (
        HealthLog.query.filter(HealthLog.is_valid.is_(True), HealthLog.date_time >= start_30)
        .with_entities(HealthLog.date_time, HealthLog.status, HealthLog.health_score)
        .all()
    )
    per_day: dict = defaultdict(lambda: {"total": 0, "Good": 0, "Moderate": 0, "Poor": 0})
    for dt, status, _ in logs_30:
        bucket = per_day[local_date(dt)]
        bucket["total"] += 1
        bucket[status] += 1
    logs_per_day = []
    for offset in range(29, -1, -1):
        day = today - timedelta(days=offset)
        logs_per_day.append({"date": day.isoformat(), **per_day[day]})

    # Weekly average score for the last 12 weeks.
    start_12w = local_midnight_utc(today - timedelta(days=7 * 12 - 1))
    logs_12w = (
        HealthLog.query.filter(HealthLog.is_valid.is_(True), HealthLog.date_time >= start_12w)
        .with_entities(HealthLog.date_time, HealthLog.health_score)
        .all()
    )
    weeks: dict = defaultdict(list)
    for dt, score in logs_12w:
        idx = (today - local_date(dt)).days // 7
        weeks[idx].append(score)
    score_trend = []
    for idx in range(11, -1, -1):
        week_start = today - timedelta(days=idx * 7 + 6)
        scores = weeks.get(idx, [])
        score_trend.append(
            {
                "week_start": week_start.isoformat(),
                "avg_score": round(sum(scores) / len(scores), 2) if scores else None,
                "logs": len(scores),
            }
        )

    complaints = Complaint.query.all()
    by_status = Counter(c.status for c in complaints)
    week_ago = now - timedelta(days=7)
    logs_this_week = sum(1 for dt, _, _ in logs_30 if dt >= week_ago)

    needs_log_days = current_app.config["NEEDS_LOG_DAYS"]
    return {
        "kpis": {
            "total_sites": len(sites),
            "good": status_counts.get("Good", 0),
            "moderate": status_counts.get("Moderate", 0),
            "poor": status_counts.get("Poor", 0),
            "unlogged": status_counts.get("Unlogged", 0),
            "open_complaints": sum(1 for c in complaints if c.status not in CLOSED_COMPLAINT_STATUSES),
            "escalated_complaints": by_status.get("Escalated", 0),
            "awaiting_verification": by_status.get("Resolved", 0),
            "logs_this_week": logs_this_week,
            "avg_resolution_hours": avg_resolution_hours(
                [c for c in complaints if c.created_at >= now - timedelta(days=90)]
            ),
        },
        "status_distribution": [
            {"status": s, "count": status_counts.get(s, 0)} for s in ("Good", "Moderate", "Poor", "Unlogged")
        ],
        "logs_per_day": logs_per_day,
        "complaints_by_status": [{"status": s, "count": by_status.get(s, 0)} for s in COMPLAINT_STATUSES],
        "score_trend": score_trend,
        "needs_log_days": needs_log_days,
        "generated_at": now.isoformat() + "Z",
    }
