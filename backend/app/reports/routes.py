"""Monthly report (JSON + CSV). Reports on sites and delays — never ranks staff."""

from __future__ import annotations

import csv
import io
from collections import Counter, defaultdict
from datetime import timedelta

from flask import Response, current_app
from flask_smorest import Blueprint
from marshmallow import fields, validate

from ..models import Complaint, ComplaintHistory, HealthLog, Site
from ..utils.auth import roles_required
from ..utils.localtime import local_date, month_bounds_utc
from ..utils.schemas import BaseSchema
from ..utils.time import utcnow

blp = Blueprint("reports", __name__, url_prefix="/api/v1/reports", description="Monthly reports (Admin)")


class MonthQuery(BaseSchema):
    year = fields.Integer(required=True, validate=validate.Range(min=2020, max=2100))
    month = fields.Integer(required=True, validate=validate.Range(min=1, max=12))


def _hours(a, b) -> float:
    return (b - a).total_seconds() / 3600


def build_monthly_report(year: int, month: int) -> dict:
    start, end = month_bounds_utc(year, month)
    cfg = current_app.config

    logs = (
        HealthLog.query.filter(HealthLog.is_valid.is_(True), HealthLog.date_time >= start, HealthLog.date_time < end)
        .order_by(HealthLog.date_time)
        .all()
    )
    invalid_log_ids = {
        row[0] for row in HealthLog.query.filter(HealthLog.is_valid.is_(False)).with_entities(HealthLog.log_id).all()
    }
    raised = [
        c
        for c in Complaint.query.filter(Complaint.created_at >= start, Complaint.created_at < end).all()
        if c.log_id not in invalid_log_ids
    ]
    resolved = Complaint.query.filter(Complaint.resolved_at >= start, Complaint.resolved_at < end).all()
    closed = Complaint.query.filter(Complaint.closed_at >= start, Complaint.closed_at < end).all()
    escalation_events = ComplaintHistory.query.filter(
        ComplaintHistory.to_status == "Escalated",
        ComplaintHistory.changed_at >= start,
        ComplaintHistory.changed_at < end,
    ).all()
    escalated_ids = {h.complaint_id for h in escalation_events}
    escalated_complaints = (
        Complaint.query.filter(Complaint.complaint_id.in_(escalated_ids)).all() if escalated_ids else []
    )

    sites = {s.site_id: s for s in Site.query.all()}

    # --- per-site aggregation -----------------------------------------------
    per_site: dict = defaultdict(
        lambda: {
            "logs": 0,
            "score_sum": 0,
            "Good": 0,
            "Moderate": 0,
            "Poor": 0,
            "complaints_raised": 0,
            "complaints_resolved": 0,
            "escalations": 0,
            "resolution_hours": [],
            "overdue": 0,
        }
    )
    for log in logs:
        row = per_site[log.site_id]
        row["logs"] += 1
        row["score_sum"] += log.health_score
        row[log.status] += 1
    for c in raised:
        per_site[c.site_id]["complaints_raised"] += 1
    for c in resolved:
        row = per_site[c.site_id]
        row["complaints_resolved"] += 1
        row["resolution_hours"].append(_hours(c.created_at, c.resolved_at))
        if c.resolved_at > c.due_at:
            row["overdue"] += 1
    for c in escalated_complaints:
        per_site[c.site_id]["escalations"] += 1

    site_rows = []
    for site_id, row in sorted(per_site.items()):
        site = sites.get(site_id)
        repeat = row["complaints_raised"] >= cfg["REPEAT_MIN_COMPLAINTS"] or row["Poor"] >= cfg["REPEAT_MIN_POOR_LOGS"]
        hours = row["resolution_hours"]
        site_rows.append(
            {
                "site_id": site_id,
                "site_name": site.site_name if site else site_id,
                "site_type": site.site_type if site else None,
                "location": site.location if site else None,
                "current_status": site.current_status if site else None,
                "logs": row["logs"],
                "avg_score": round(row["score_sum"] / row["logs"], 2) if row["logs"] else None,
                "good": row["Good"],
                "moderate": row["Moderate"],
                "poor": row["Poor"],
                "complaints_raised": row["complaints_raised"],
                "complaints_resolved": row["complaints_resolved"],
                "escalations": row["escalations"],
                "resolved_late": row["overdue"],
                "avg_resolution_hours": round(sum(hours) / len(hours), 1) if hours else None,
                "repeat_problem_spot": repeat,
            }
        )

    # --- daily series ------------------------------------------------------------
    first_day = local_date(start)
    last_day = local_date(end - timedelta(seconds=1))
    by_day: dict = defaultdict(lambda: {"total": 0, "score_sum": 0, "Poor": 0})
    for log in logs:
        d = by_day[local_date(log.date_time)]
        d["total"] += 1
        d["score_sum"] += log.health_score
        d["Poor"] += log.status == "Poor"
    daily = []
    day = first_day
    today = local_date(utcnow())
    while day <= last_day and day <= today:
        d = by_day[day]
        daily.append(
            {
                "date": day.isoformat(),
                "logs": d["total"],
                "poor": d["Poor"],
                "avg_score": round(d["score_sum"] / d["total"], 2) if d["total"] else None,
            }
        )
        day += timedelta(days=1)

    status_counts = Counter(log.status for log in logs)
    resolution = [_hours(c.created_at, c.resolved_at) for c in resolved]
    repeat_spots = [r for r in site_rows if r["repeat_problem_spot"]]
    return {
        "year": year,
        "month": month,
        "period": {"start_utc": start.isoformat() + "Z", "end_utc": end.isoformat() + "Z"},
        "rules": {
            "repeat_min_complaints": cfg["REPEAT_MIN_COMPLAINTS"],
            "repeat_min_poor_logs": cfg["REPEAT_MIN_POOR_LOGS"],
            "sla_hours": cfg["COMPLAINT_SLA_HOURS"],
        },
        "summary": {
            "logs": len(logs),
            "sites_logged": len({log.site_id for log in logs}),
            "avg_score": round(sum(log.health_score for log in logs) / len(logs), 2) if logs else None,
            "status_distribution": {s: status_counts.get(s, 0) for s in ("Good", "Moderate", "Poor")},
            "complaints_raised": len(raised),
            "complaints_resolved": len(resolved),
            "complaints_closed": len(closed),
            "complaints_escalated": len(escalated_ids),
            "resolved_within_sla": sum(1 for c in resolved if c.resolved_at <= c.due_at),
            "avg_resolution_hours": round(sum(resolution) / len(resolution), 1) if resolution else None,
            "repeat_problem_spots": len(repeat_spots),
        },
        "sites": site_rows,
        "repeat_problem_spots": repeat_spots,
        "daily": daily,
    }


@blp.route("/monthly", methods=["GET"])
@roles_required("Admin")
@blp.arguments(MonthQuery, location="query")
def monthly(args):
    return build_monthly_report(args["year"], args["month"])


CSV_COLUMNS = (
    "site_id",
    "site_name",
    "site_type",
    "location",
    "logs",
    "avg_score",
    "good",
    "moderate",
    "poor",
    "complaints_raised",
    "complaints_resolved",
    "escalations",
    "resolved_late",
    "avg_resolution_hours",
    "repeat_problem_spot",
)


@blp.route("/monthly.csv", methods=["GET"])
@roles_required("Admin")
@blp.arguments(MonthQuery, location="query")
def monthly_csv(args):
    report = build_monthly_report(args["year"], args["month"])
    buf = io.StringIO()
    writer = csv.writer(buf)
    s = report["summary"]
    writer.writerow(["AquaTrace monthly report", f"{args['year']}-{args['month']:02d}"])
    writer.writerow(["Logs", s["logs"], "Average score", s["avg_score"]])
    writer.writerow(
        [
            "Complaints raised",
            s["complaints_raised"],
            "Resolved",
            s["complaints_resolved"],
            "Closed",
            s["complaints_closed"],
            "Escalated",
            s["complaints_escalated"],
        ]
    )
    writer.writerow(["Average resolution (hours)", s["avg_resolution_hours"]])
    writer.writerow([])
    writer.writerow(CSV_COLUMNS)
    for row in report["sites"]:
        writer.writerow(["yes" if row[c] is True else ("no" if row[c] is False else row[c]) for c in CSV_COLUMNS])
    filename = f"aquatrace-report-{args['year']}-{args['month']:02d}.csv"
    return Response(
        "﻿" + buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
