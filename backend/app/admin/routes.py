"""Admin-only maintenance actions."""

from __future__ import annotations

from flask import current_app
from flask_smorest import Blueprint, abort

from ..services.demo_seed import reset_demo_data
from ..utils.auth import roles_required

blp = Blueprint("admin", __name__, url_prefix="/api/v1/admin", description="Admin tools")


@blp.route("/reset-demo", methods=["POST"])
@roles_required("Admin")
def reset_demo():
    """Wipe all data and reload the demo seed (disabled unless ALLOW_DEMO_RESET=1)."""
    if not current_app.config["ALLOW_DEMO_RESET"]:
        abort(403, message="Demo reset is disabled on this server.")
    summary = reset_demo_data()
    return {"message": "Demo data reset. Please log in again.", **summary}
