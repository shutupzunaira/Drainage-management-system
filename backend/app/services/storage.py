"""One StorageService interface; local disk in development, Cloudinary in production.

Render's disk is ephemeral, so production must use Cloudinary.
"""

from __future__ import annotations

import os
import re
import uuid
from abc import ABC, abstractmethod

from flask import current_app


class StorageError(RuntimeError):
    pass


class StorageService(ABC):
    @abstractmethod
    def save(self, data: bytes, folder: str, ext: str = "jpg", content_type: str = "image/jpeg") -> str:
        """Store bytes and return a URL the browser can load."""

    @abstractmethod
    def delete(self, url: str | None) -> None:
        """Delete a previously stored object. Never raises for missing files."""


class LocalStorage(StorageService):
    """Files under UPLOAD_DIR, served by GET /api/v1/media/<path>."""

    def __init__(self, root: str, public_api_url: str = ""):
        self.root = os.path.abspath(root)
        self.prefix = f"{public_api_url}/api/v1/media/"

    def _safe_path(self, rel: str) -> str:
        path = os.path.abspath(os.path.join(self.root, rel))
        if not path.startswith(self.root + os.sep):
            raise StorageError("Invalid media path.")
        return path

    def save(self, data: bytes, folder: str, ext: str = "jpg", content_type: str = "image/jpeg") -> str:
        folder = re.sub(r"[^a-zA-Z0-9_-]", "", folder) or "misc"
        rel = f"{folder}/{uuid.uuid4().hex}.{ext}"
        path = self._safe_path(rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as fh:
            fh.write(data)
        return self.prefix + rel

    def delete(self, url: str | None) -> None:
        if not url or "/api/v1/media/" not in url:
            return
        rel = url.split("/api/v1/media/", 1)[1]
        try:
            os.remove(self._safe_path(rel))
        except (FileNotFoundError, StorageError):
            pass

    def path_for(self, rel: str) -> str:
        return self._safe_path(rel)


class CloudinaryStorage(StorageService):
    def __init__(self, cloudinary_url: str | None, base_folder: str):
        import cloudinary

        if not cloudinary_url:
            raise StorageError("CLOUDINARY_URL is not set.")
        os.environ.setdefault("CLOUDINARY_URL", cloudinary_url)
        cloudinary.reset_config()
        cloudinary.config(secure=True)
        self.base_folder = base_folder

    def save(self, data: bytes, folder: str, ext: str = "jpg", content_type: str = "image/jpeg") -> str:
        import cloudinary.uploader

        public_id = uuid.uuid4().hex
        result = cloudinary.uploader.upload(
            data,
            folder=f"{self.base_folder}/{folder}",
            public_id=public_id,
            resource_type="image",
            overwrite=False,
        )
        return result["secure_url"]

    def delete(self, url: str | None) -> None:
        if not url or "res.cloudinary.com" not in url:
            return
        import cloudinary.uploader

        match = re.search(r"/upload/(?:v\d+/)?(.+)\.[a-zA-Z0-9]+$", url)
        if not match:
            return
        try:
            cloudinary.uploader.destroy(match.group(1), resource_type="image")
        except Exception:  # noqa: BLE001 - deletion is best effort
            current_app.logger.warning("Cloudinary delete failed for %s", url)


def get_storage() -> StorageService:
    app = current_app._get_current_object()
    cached = app.extensions.get("aquatrace_storage")
    if cached is not None:
        return cached
    backend = app.config["STORAGE_BACKEND"]
    if backend == "cloudinary":
        storage: StorageService = CloudinaryStorage(app.config["CLOUDINARY_URL"], app.config["CLOUDINARY_FOLDER"])
    else:
        storage = LocalStorage(app.config["UPLOAD_DIR"], app.config["PUBLIC_API_URL"])
    app.extensions["aquatrace_storage"] = storage
    return storage
