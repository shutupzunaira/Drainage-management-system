"""App factory for the Campus Water Body & Drainage Health Log Portal API."""

from __future__ import annotations

import logging
import os
import tempfile

from dotenv import load_dotenv
from flask import Flask

load_dotenv()

from .config import CONFIGS  # noqa: E402
from .extensions import api, cors, db, jwt, limiter, mail, migrate, talisman  # noqa: E402

CSP = {
    "default-src": "'self'",
    "img-src": ["'self'", "data:", "https://res.cloudinary.com", "https://cdn.jsdelivr.net"],
    "script-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    "style-src": ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
    "frame-ancestors": "'none'",
}


def _engine_options(app: Flask) -> dict:
    uri = app.config["SQLALCHEMY_DATABASE_URI"]
    if uri.startswith("sqlite"):
        return {}
    options: dict = {"pool_pre_ping": True, "pool_recycle": 280, "pool_size": 5, "max_overflow": 5}
    if uri.startswith("mysql"):
        ssl: dict | None = None
        ca_path = app.config.get("DB_SSL_CA")
        ca_pem = app.config.get("DB_SSL_CA_PEM")
        if ca_pem:
            fd, ca_path = tempfile.mkstemp(prefix="db-ca-", suffix=".pem")
            with os.fdopen(fd, "w") as fh:
                fh.write(ca_pem.replace("\\n", "\n"))
        if ca_path:
            ssl = {"ca": ca_path}
        elif app.config.get("DB_SSL"):
            import certifi

            ssl = {"ca": certifi.where()}
        if ssl:
            options["connect_args"] = {"ssl": ssl}
    return options


def create_app(config_name: str | None = None) -> Flask:
    config_name = config_name or os.getenv("APP_ENV", "development")
    app = Flask(__name__)
    app.config.from_object(CONFIGS[config_name])
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = _engine_options(app)
    app.json.sort_keys = False

    # Trust N proxy hops for the client IP (rate limiting). Vercel → Render = 2.
    proxy_hops = int(os.getenv("PROXY_FIX_X_FOR", "1"))
    if proxy_hops > 0:
        from werkzeug.middleware.proxy_fix import ProxyFix

        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=proxy_hops, x_proto=1, x_host=1)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    if config_name == "production":
        insecure = [k for k in ("SECRET_KEY", "JWT_SECRET_KEY") if "dev-" in str(app.config[k])]
        if insecure:
            raise RuntimeError(f"Set strong values for {', '.join(insecure)} in production.")

    db.init_app(app)
    migrate.init_app(app, db, compare_type=True)
    jwt.init_app(app)
    mail.init_app(app)
    limiter.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-CSRF-TOKEN"],
        expose_headers=["Content-Disposition"],
    )
    talisman.init_app(
        app,
        force_https=app.config["FORCE_HTTPS"],
        strict_transport_security=app.config["FORCE_HTTPS"],
        session_cookie_secure=app.config["JWT_COOKIE_SECURE"],
        content_security_policy=CSP,
        frame_options="DENY",
        referrer_policy="strict-origin-when-cross-origin",
    )
    api.init_app(app)

    from . import models  # noqa: F401 - register tables
    from .utils.errors import register_error_handlers

    _register_jwt_callbacks()
    register_error_handlers(app)
    _register_blueprints()

    if not os.path.isdir(app.config["UPLOAD_DIR"]) and app.config["STORAGE_BACKEND"] == "local":
        os.makedirs(app.config["UPLOAD_DIR"], exist_ok=True)

    from .seed_cli import register_cli

    register_cli(app)

    # `flask run` only (the reloader child); Gunicorn deployments use run_scheduler.py.
    if app.config["RUN_SCHEDULER"] and os.getenv("WERKZEUG_RUN_MAIN") == "true":
        from .scheduler import start_scheduler

        start_scheduler(app)
    return app


def _register_blueprints() -> None:
    from .admin.routes import blp as admin_blp
    from .auth.routes import blp as auth_blp
    from .complaints.routes import blp as complaints_blp
    from .cron.routes import blp as cron_blp
    from .dashboard.routes import blp as dashboard_blp
    from .logs.routes import blp as logs_blp
    from .notifications.routes import blp as notifications_blp
    from .public.routes import blp as public_blp
    from .reports.routes import blp as reports_blp
    from .sites.routes import blp as sites_blp
    from .users.routes import blp as users_blp

    for blp in (
        public_blp,
        auth_blp,
        users_blp,
        sites_blp,
        logs_blp,
        complaints_blp,
        notifications_blp,
        dashboard_blp,
        reports_blp,
        cron_blp,
        admin_blp,
    ):
        api.register_blueprint(blp)


def _register_jwt_callbacks() -> None:
    from flask import jsonify

    from .models import User

    @jwt.user_lookup_loader
    def _load_user(_header, payload):
        user = db.session.get(User, int(payload["sub"]))
        return user if user is not None and user.is_active else None

    def _err(message: str, status: int = 401):
        resp = jsonify({"code": status, "status": "Unauthorized" if status == 401 else "Error", "message": message})
        resp.status_code = status
        return resp

    @jwt.user_lookup_error_loader
    def _lookup_error(_header, _payload):
        return _err("Your account is not active. Please log in again.")

    @jwt.expired_token_loader
    def _expired(_header, _payload):
        return _err("Session expired.")

    @jwt.invalid_token_loader
    def _invalid(reason):
        return _err("Invalid session. Please log in again.")

    @jwt.unauthorized_loader
    def _missing(reason):
        if "CSRF" in reason:
            return _err("Security check failed. Please refresh the page.", 403)
        return _err("Please log in to continue.")
