"""Azure AI Document Intelligence client.

Parses PDFs / datasheets / expert-feedback documents into text. Falls back to a
best-effort plain-text/UTF-8 decode when Document Intelligence is not
configured, so ingestion still produces indexable text offline.
"""

from __future__ import annotations

from typing import Any

from ..config import get_settings
from .credentials import get_credential
from .retry import with_retries


class DocumentIntelligence:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: Any | None = None

    @property
    def configured(self) -> bool:
        return self.settings.document_intelligence_configured

    def _get_client(self) -> Any | None:
        if not self.configured:
            return None
        if self._client is not None:
            return self._client
        cred = get_credential()
        if cred is None:
            return None
        try:
            from azure.ai.documentintelligence import DocumentIntelligenceClient  # type: ignore

            self._client = DocumentIntelligenceClient(
                endpoint=self.settings.azure_document_intelligence_endpoint,
                credential=cred,
            )
            return self._client
        except ImportError:
            return None

    def extract_text(self, data: bytes, content_type: str) -> str:
        client = self._get_client()
        if client is None:
            return _fallback_extract(data, content_type)

        def _call() -> str:
            poller = client.begin_analyze_document("prebuilt-read", body=data)
            result = poller.result()
            return getattr(result, "content", "") or ""

        try:
            return with_retries(_call)
        except Exception:
            return _fallback_extract(data, content_type)


def _fallback_extract(data: bytes, content_type: str) -> str:
    if content_type.startswith("text/") or content_type in (
        "application/json",
        "application/xml",
    ):
        try:
            return data.decode("utf-8", errors="replace")
        except Exception:
            return ""
    # Binary (e.g. PDF) without Document Intelligence — return a marker so the
    # pipeline records that OCR/parse is needed rather than silently losing it.
    return f"[binary document, {len(data)} bytes — configure Document Intelligence to parse {content_type}]"


_di: DocumentIntelligence | None = None


def get_document_intelligence() -> DocumentIntelligence:
    global _di
    if _di is None:
        _di = DocumentIntelligence()
    return _di
