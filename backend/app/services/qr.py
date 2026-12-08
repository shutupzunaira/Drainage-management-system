"""QR codes encoding {FRONTEND_URL}/log/<site_id>."""

from __future__ import annotations

import io

import qrcode
import qrcode.image.svg
from flask import current_app
from qrcode.constants import ERROR_CORRECT_M

from .storage import get_storage


def site_log_url(site_id: str) -> str:
    return f"{current_app.config['FRONTEND_URL']}/log/{site_id}"


def _make(site_id: str) -> qrcode.QRCode:
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=12, border=2)
    qr.add_data(site_log_url(site_id))
    qr.make(fit=True)
    return qr


def qr_png(site_id: str) -> bytes:
    img = _make(site_id).make_image(fill_color="#04111f", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def qr_svg(site_id: str) -> bytes:
    img = _make(site_id).make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue()


def store_qr(site) -> str:
    """Generate the PNG, upload it via the storage service and set site.qr_code."""
    storage = get_storage()
    if site.qr_code:
        storage.delete(site.qr_code)
    site.qr_code = storage.save(qr_png(site.site_id), "qr", ext="png", content_type="image/png")
    return site.qr_code
