"""Role checks. The frontend hides routes by role, but this is the real guard."""

from __future__ import annotations

from functools import wraps

from flask_jwt_extended import get_current_user, verify_jwt_in_request
from flask_smorest import abort

from ..models import User


def roles_required(*roles: str):
    """Require a logged-in, active user; if roles are given, the user must have one."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user: User | None = get_current_user()
            if user is None or not user.is_active:
                abort(401, message="Please log in again.")
            if roles and user.role not in roles:
                abort(403, message="You do not have permission to do this.")
            return fn(*args, **kwargs)

        return wrapper

    return decorator


login_required = roles_required()


def current_user() -> User:
    return get_current_user()
