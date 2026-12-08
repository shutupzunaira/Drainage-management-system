"""Register, login, logout, refresh, me."""

from __future__ import annotations

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from flask import current_app, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_csrf_token,
    get_current_user,
    get_jwt,
    set_access_cookies,
    set_refresh_cookies,
    unset_jwt_cookies,
    verify_jwt_in_request,
)
from flask_smorest import Blueprint, abort
from marshmallow import fields, validate, validates

from ..extensions import db, limiter
from ..models import User
from ..utils.auth import current_user, login_required
from ..utils.schemas import BaseSchema, EmailField, TrimmedString, validate_college_email, validate_password
from ..utils.time import utcnow

blp = Blueprint("auth", __name__, url_prefix="/api/v1/auth", description="Authentication")
hasher = PasswordHasher()


def hash_password(raw: str) -> str:
    return hasher.hash(raw)


def verify_password(hashed: str, raw: str) -> bool:
    try:
        return hasher.verify(hashed, raw)
    except (VerificationError, InvalidHashError):
        return False


class RegisterSchema(BaseSchema):
    name = TrimmedString(required=True, validate=validate.Length(min=2, max=100))
    email_id = EmailField(required=True)
    password = fields.String(required=True, load_only=True)
    department = TrimmedString(load_default=None, allow_none=True, validate=validate.Length(max=100))
    accept_privacy = fields.Boolean(required=True)

    @validates("email_id")
    def _email(self, value, **kwargs):
        validate_college_email(value)

    @validates("password")
    def _password(self, value, **kwargs):
        validate_password(value)

    @validates("accept_privacy")
    def _privacy(self, value, **kwargs):
        if value is not True:
            from marshmallow import ValidationError

            raise ValidationError("Please accept the privacy notice.")


class LoginSchema(BaseSchema):
    email_id = EmailField(required=True)
    password = fields.String(required=True, load_only=True, validate=validate.Length(min=1, max=128))


def _csrf(token: str) -> str | None:
    try:
        return get_csrf_token(token)
    except KeyError:  # CSRF protection disabled
        return None


def _login_response(user: User, status: int = 200):
    access = create_access_token(identity=str(user.user_id), additional_claims={"role": user.role})
    refresh = create_refresh_token(identity=str(user.user_id))
    resp = jsonify(
        {
            "user": user.to_dict(),
            "csrf": {"access": _csrf(access), "refresh": _csrf(refresh)},
        }
    )
    resp.status_code = status
    set_access_cookies(resp, access)
    set_refresh_cookies(resp, refresh)
    return resp


@blp.route("/register", methods=["POST"])
@blp.arguments(RegisterSchema)
@limiter.limit(lambda: current_app.config["LOGIN_RATE_LIMIT"])
def register(data):
    """Self-registration always creates a Student account."""
    if User.query.filter_by(email_id=data["email_id"]).first():
        abort(409, message="An account with this email already exists. Try logging in.")
    user = User(
        name=data["name"],
        email_id=data["email_id"],
        password_hash=hash_password(data["password"]),
        role="Student",
        department=data.get("department"),
        is_active=True,
        created_at=utcnow(),
    )
    db.session.add(user)
    db.session.commit()
    return _login_response(user, 201)


@blp.route("/login", methods=["POST"])
@blp.arguments(LoginSchema)
@limiter.limit(lambda: current_app.config["LOGIN_RATE_LIMIT"])
def login(data):
    user = User.query.filter_by(email_id=data["email_id"]).first()
    if user is None or not verify_password(user.password_hash, data["password"]):
        abort(401, message="Incorrect email or password.")
    if not user.is_active:
        abort(403, message="Your account is deactivated. Contact the facility in-charge.")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hash_password(data["password"])
        db.session.commit()
    return _login_response(user)


def _user_from_refresh_cookie() -> tuple[User | None, dict | None]:
    raw = request.cookies.get(current_app.config.get("JWT_REFRESH_COOKIE_NAME", "refresh_token_cookie"))
    if not raw:
        return None, None
    try:
        claims = decode_token(raw)
    except Exception:  # noqa: BLE001 - expired/invalid means "log in again"
        return None, None
    if claims.get("type") != "refresh":
        return None, None
    user = db.session.get(User, int(claims["sub"]))
    if user is None or not user.is_active:
        return None, None
    return user, claims


def _with_new_access(user: User, refresh_csrf: str | None):
    access = create_access_token(identity=str(user.user_id), additional_claims={"role": user.role})
    resp = jsonify({"user": user.to_dict(), "csrf": {"access": _csrf(access), "refresh": refresh_csrf}})
    set_access_cookies(resp, access)
    return resp


@blp.route("/refresh", methods=["POST"])
def refresh():
    """Issue a new access cookie from the refresh cookie.

    CSRF is not required here: the endpoint only rotates the caller's own
    access cookie and a cross-site attacker cannot read the response.
    """
    user, claims = _user_from_refresh_cookie()
    if user is None:
        resp = jsonify({"code": 401, "status": "Unauthorized", "message": "Session expired. Please log in again."})
        resp.status_code = 401
        unset_jwt_cookies(resp)
        return resp
    return _with_new_access(user, claims.get("csrf"))


@blp.route("/session", methods=["GET"])
def session():
    """Current session without errors for anonymous visitors (always 200).

    Returns the user from a valid access cookie, silently renews an expired one from
    the refresh cookie, or {"user": null}.
    """
    try:
        verify_jwt_in_request(optional=True)
        user = get_current_user()
        if user is not None and user.is_active:
            return {"user": user.to_dict(), "csrf": {"access": get_jwt().get("csrf")}}
    except Exception:  # noqa: BLE001 - expired or invalid access token
        pass
    user, claims = _user_from_refresh_cookie()
    if user is not None:
        return _with_new_access(user, claims.get("csrf"))
    return {"user": None, "csrf": None}


@blp.route("/logout", methods=["POST"])
def logout():
    resp = jsonify({"message": "Logged out."})
    unset_jwt_cookies(resp)
    return resp


@blp.route("/me", methods=["GET"])
@login_required
def me():
    return {"user": current_user().to_dict(), "csrf": {"access": get_jwt().get("csrf")}}
