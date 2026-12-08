"""Standalone scheduler process for self-hosted mode (docker-compose `scheduler` service).

Runs exactly once per deployment, so Gunicorn workers never duplicate jobs.
Requires RUN_SCHEDULER=1. On free PaaS tiers use the GitHub Actions cron instead.
"""

import logging
import os
import sys

from apscheduler.schedulers.blocking import BlockingScheduler

from app import create_app
from app.services.escalation import escalate_overdue
from app.services.notifications import retry_pending_emails

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("scheduler")


def main() -> int:
    if os.getenv("RUN_SCHEDULER", "0").lower() not in ("1", "true", "yes"):
        log.error("RUN_SCHEDULER is not enabled; refusing to start.")
        return 1
    app = create_app()

    def run(job):
        with app.app_context():
            try:
                log.info("%s -> %s", job.__name__, job())
            except Exception:  # noqa: BLE001
                log.exception("%s failed", job.__name__)

    sched = BlockingScheduler(timezone="UTC", job_defaults={"coalesce": True, "max_instances": 1})
    sched.add_job(run, "cron", minute=5, args=[escalate_overdue], id="escalate")
    sched.add_job(run, "interval", minutes=10, args=[retry_pending_emails], id="retry_emails")
    log.info("Scheduler running: escalation hourly at :05, email retry every 10 minutes")
    run(escalate_overdue)
    sched.start()
    return 0


if __name__ == "__main__":
    sys.exit(main())
