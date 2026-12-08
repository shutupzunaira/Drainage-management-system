"""Consistent JSON error bodies: {"code", "status", "message", "errors"?}."""

from __future__ import annotations

from http import HTTPStatus

from flask import jsonify
from werkzeug.exceptions import RequestEntityTooLarge

from ..services.complaint_fsm import TransitionError, TransitionInputError, TransitionPermissionError
from ..services.images import ImageValidationError


class ApiError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None, errors: dict | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code
        self.errors = errors


def error_body(status: int, message: str, *, code: str | None = None, errors: dict | None = None):
    body = {"code": status, "status": HTTPStatus(status).phrase, "message": message}
    if code:
        body["error"] = code
    if errors:
        body["errors"] = errors
    return jsonify(body), status


def register_error_handlers(app) -> None:
    @app.errorhandler(ApiError)
    def _api_error(err: ApiError):
        return error_body(err.status, err.message, code=err.code, errors=err.errors)

    @app.errorhandler(TransitionError)
    def _fsm(err):
        return error_body(409, str(err), code="invalid_transition")

    @app.errorhandler(TransitionPermissionError)
    def _fsm_perm(err):
        return error_body(403, str(err), code="forbidden")

    @app.errorhandler(TransitionInputError)
    def _fsm_input(err):
        return error_body(422, str(err), code="missing_input")

    @app.errorhandler(ImageValidationError)
    def _image(err):
        return error_body(422, str(err), code="invalid_photo", errors={"photo": [str(err)]})

    @app.errorhandler(RequestEntityTooLarge)
    def _too_large(err):
        return error_body(413, "The upload is too large. Photos must be at most 5 MB.", code="too_large")

    @app.errorhandler(429)
    def _rate(err):
        return error_body(429, "Too many attempts. Please wait a minute and try again.", code="rate_limited")
