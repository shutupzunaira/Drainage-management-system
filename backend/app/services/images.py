"""Photo validation and compression with Pillow.

- Rejects files over MAX_PHOTO_BYTES (5 MB) and anything that is not a real image.
- Re-encodes to JPEG, max 1600 px on the long side, EXIF (incl. GPS) stripped,
  quality lowered until the output is under 1 MB.
"""

from __future__ import annotations

import io

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_OUTPUT_BYTES = 1024 * 1024
MAX_SIDE = 1600
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "HEIF", "MPO", "GIF", "BMP"}

# Guard against decompression bombs (a tiny file that expands to gigapixels).
Image.MAX_IMAGE_PIXELS = 60_000_000


class ImageValidationError(ValueError):
    pass


def process_photo(raw: bytes) -> bytes:
    max_bytes = current_app.config["MAX_PHOTO_BYTES"]
    if not raw:
        raise ImageValidationError("The photo is empty.")
    if len(raw) > max_bytes:
        raise ImageValidationError(f"The photo must be at most {max_bytes // (1024 * 1024)} MB.")

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()
        img = Image.open(io.BytesIO(raw))
        fmt = (img.format or "").upper()
        img.load()
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ImageValidationError("The file is not a valid image.") from exc

    if fmt not in ALLOWED_FORMATS:
        raise ImageValidationError("Upload a JPEG, PNG or WebP photo.")

    img = ImageOps.exif_transpose(img)  # honour camera rotation, then drop EXIF
    if img.mode not in ("RGB", "L"):
        background = Image.new("RGB", img.size, (255, 255, 255))
        rgba = img.convert("RGBA")
        background.paste(rgba, mask=rgba.split()[-1])
        img = background
    elif img.mode == "L":
        img = img.convert("RGB")

    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)

    side = MAX_SIDE
    for quality in (82, 74, 66, 58, 50, 42, 35):
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True, progressive=True)
        if buf.tell() <= MAX_OUTPUT_BYTES:
            return buf.getvalue()
    # Extremely noisy images: shrink further until it fits.
    while side > 400:
        side = int(side * 0.75)
        img.thumbnail((side, side), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=60, optimize=True)
        if buf.tell() <= MAX_OUTPUT_BYTES:
            return buf.getvalue()
    raise ImageValidationError("Could not compress the photo below 1 MB.")
