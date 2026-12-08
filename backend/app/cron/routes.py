"""Protected cron endpoints, called by GitHub Actions (free Render instances sleep)."""

from __future__ import annotations

import hmac

from flask import current_app, request
from flask_smorest import Blueprint, abort

from ..services.escalation import escalate_overdue
from ..services.notifications import retry_pending_emails

blp = Blueprint("cron", __name__, url_prefix="/api/v1/cron", description="Scheduled jobs (X-Cron-Secret)")


def _check_secret() -> None:
    expected = current_app.config.get("CRON_SECRET") or ""
    if not expected:
        abort(503, message="CRON_SECRET is not configured on the server.")
    given = request.headers.get("X-Cron-Secret", "")
    if not hmac.compare_digest(given.encode(), expected.encode()):
        abort(403, message="Invalid cron secret.")


@blp.route("/escalate", methods=["POST"])
def cron_escalate():
    _check_secret()
    return escalate_overdue()


@blp.route("/retry-emails", methods=["POST"])
def cron_retry_emails():
    _check_secret()
    return retry_pending_emails()
