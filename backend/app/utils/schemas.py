"""Shared marshmallow pieces."""

from __future__ import annotations

import re

from flask import current_app
from marshmallow import EXCLUDE, Schema, ValidationError, fields, validate


class BaseSchema(Schema):
    class Meta:
        unknown = EXCLUDE


PASSWORD_RULE = re.compile(r"^(?=.*[A-Za-z])(?=.*\d).{8,128}$")


def validate_password(value: str) -> None:
    if not PASSWORD_RULE.match(value or ""):
        raise ValidationError("Use at least 8 characters with a letter and a number.")


def validate_college_email(value: str) -> None:
    value = (value or "").strip().lower()
    domains = current_app.config["COLLEGE_EMAIL_DOMAINS"]
    if "@" not in value or value.rsplit("@", 1)[1] not in domains:
        raise ValidationError(f"Use your college email ({' or '.join('@' + d for d in domains)}).")


class TrimmedString(fields.String):
    def _deserialize(self, value, attr, data, **kwargs):
        result = super()._deserialize(value, attr, data, **kwargs)
        return result.strip() if isinstance(result, str) else result


class EmailField(TrimmedString):
    def __init__(self, **kwargs):
        kwargs.setdefault("validate", [validate.Email(error="Enter a valid email address."), validate.Length(max=120)])
        super().__init__(**kwargs)

    def _deserialize(self, value, attr, data, **kwargs):
        return super()._deserialize(value, attr, data, **kwargs).lower()


class PaginationSchema(BaseSchema):
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=50, validate=validate.Range(min=1, max=200))
