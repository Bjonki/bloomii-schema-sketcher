"""Blob storage client (artifact storage).

Managed-Identity based. Degrades to a local on-disk store when Azure Storage is
not configured, so uploads keep working in local-first mode.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from ..config import get_settings
from .credentials import get_credential

_LOCAL_ROOT = Path(os.environ.get("BLOOMII_LOCAL_BLOB_DIR", ".local-blobs"))


class BlobStore:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: Any | None = None

    @property
    def configured(self) -> bool:
        return self.settings.storage_configured

    def _account_url(self) -> str:
        return f"https://{self.settings.azure_storage_account}.blob.core.windows.net"

    def _service(self) -> Any | None:
        if not self.configured:
            return None
        if self._client is not None:
            return self._client
        cred = get_credential()
        if cred is None:
            return None
        try:
            from azure.storage.blob import BlobServiceClient  # type: ignore

            self._client = BlobServiceClient(account_url=self._account_url(), credential=cred)
            return self._client
        except ImportError:
            return None

    def ensure_container(self, container: str) -> None:
        svc = self._service()
        if svc is None:
            (_LOCAL_ROOT / container).mkdir(parents=True, exist_ok=True)
            return
        try:
            svc.create_container(container)
        except Exception:
            # Already exists or insufficient permissions — surfaced elsewhere.
            pass

    def upload(self, container: str, blob_name: str, data: bytes, content_type: str) -> str:
        """Upload bytes and return the blob URL (or a local file URI offline)."""
        svc = self._service()
        if svc is None:
            path = _LOCAL_ROOT / container / blob_name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            return path.resolve().as_uri()

        from azure.core.exceptions import ResourceNotFoundError  # type: ignore
        from azure.storage.blob import ContentSettings  # type: ignore

        content_settings = ContentSettings(content_type=content_type)
        client = svc.get_blob_client(container=container, blob=blob_name)
        try:
            client.upload_blob(data, overwrite=True, content_settings=content_settings)
        except ResourceNotFoundError:
            # The per-project container does not exist yet — create it and retry.
            self.ensure_container(container)
            client.upload_blob(data, overwrite=True, content_settings=content_settings)
        return client.url

    def download(self, container: str, blob_name: str) -> bytes:
        svc = self._service()
        if svc is None:
            return (_LOCAL_ROOT / container / blob_name).read_bytes()
        client = svc.get_blob_client(container=container, blob=blob_name)
        return client.download_blob().readall()


_store: BlobStore | None = None


def get_blob_store() -> BlobStore:
    global _store
    if _store is None:
        _store = BlobStore()
    return _store
