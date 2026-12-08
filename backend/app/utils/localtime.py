"""Campus-local calendar helpers (days and months are counted in Asia/Kolkata)."""

from __future__ import annotations

import os
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from .time import utcnow

LOCAL_TZ = ZoneInfo(os.getenv("APP_TIMEZONE", "Asia/Kolkata"))


def local_date(dt_utc: datetime | None) -> date:
    dt_utc = dt_utc or utcnow()
    return dt_utc.replace(tzinfo=UTC).astimezone(LOCAL_TZ).date()


def local_midnight_utc(day: date) -> datetime:
    """Naive-UTC datetime of local midnight at the start of `day`."""
    local = datetime(day.year, day.month, day.day, tzinfo=LOCAL_TZ)
    return local.astimezone(UTC).replace(tzinfo=None)


def month_bounds_utc(year: int, month: int) -> tuple[datetime, datetime]:
    start = date(year, month, 1)
    end = date(year + (month == 12), 1 if month == 12 else month + 1, 1)
    return local_midnight_utc(start), local_midnight_utc(end)
