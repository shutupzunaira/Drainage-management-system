"""In-process APScheduler — only for self-hosted mode (RUN_SCHEDULER=1).

On free PaaS tiers the instance sleeps, so the GitHub Actions cron workflow calls
the protected /api/v1/cron/* endpoints instead. `flask run` (development) starts
it in-process when RUN_SCHEDULER=1; self-hosted production uses the separate
`run_scheduler.py` process so Gunicorn workers never run jobs twice.
"""

from __future__ import annotations

import logging

from apscheduler.schedulers.background import BackgroundScheduler

log = logging.getLogger(__name__)
_scheduler: BackgroundScheduler | None = None


def start_scheduler(app) -> BackgroundScheduler | None:
    global _scheduler
    if _scheduler is not None or not app.config.get("RUN_SCHEDULER"):
        return _scheduler

    from .services.escalation import escalate_overdue
    from .services.notifications import retry_pending_emails

    def run(job):
        with app.app_context():
            try:
                result = job()
                log.info("Scheduled job %s: %s", job.__name__, result)
            except Exception:  # noqa: BLE001
                log.exception("Scheduled job %s failed", job.__name__)

    sched = BackgroundScheduler(timezone="UTC", job_defaults={"coalesce": True, "max_instances": 1})
    sched.add_job(run, "interval", hours=1, args=[escalate_overdue], id="escalate")
    sched.add_job(run, "interval", minutes=10, args=[retry_pending_emails], id="retry_emails")
    sched.start()
    _scheduler = sched
    log.info("APScheduler started (hourly escalation, 10-minute email retry)")
    return sched
