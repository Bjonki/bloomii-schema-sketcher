"""Datasheet parsing + storage.

Parses PDFs/images via Azure AI Document Intelligence (page numbers + tables),
with a plain-text fallback offline. Holds the in-memory datasheet + spec store.
Copyright/access: only user-provided documents are parsed — nothing is scraped.
"""

from __future__ import annotations

import threading

from ..azure import get_blob_store, get_document_intelligence
from .datasheet_types import (
    ComponentRole,
    DatasheetDocument,
    DocumentType,
    ExtractedComponentSpec,
    ParseStatus,
)
from .extraction_prompts import DOC_TYPE_HINTS, ROLE_HINTS

_PDF_IMAGE = {"application/pdf", "image/png", "image/jpeg", "image/webp"}


def blob_container_for(project_id: str) -> str:
    safe = project_id.lower().replace("_", "-")
    return f"ds-{safe}"


def store_raw_datasheet(doc: DatasheetDocument, data: bytes) -> str:
    container = blob_container_for(doc.projectId)
    blob = get_blob_store()
    blob.ensure_container(container)
    blob_name = f"{doc.hash}-{doc.filename}"
    return blob.upload(container, blob_name, data, doc.contentType)


def _split_pages(text: str) -> list[dict]:
    if not text.strip():
        return []
    parts = text.split("\f")
    if len(parts) > 1:
        return [{"pageNumber": i + 1, "text": p, "tables": []} for i, p in enumerate(parts) if p.strip()]
    return [{"pageNumber": 1, "text": text, "tables": []}]


def parse_datasheet(doc: DatasheetDocument, data: bytes) -> list[dict]:
    """Return pages [{pageNumber, text, tables}]. Uses Document Intelligence for
    PDFs/images when configured, else a text fallback."""
    ct = (doc.contentType or "").split(";")[0].strip().lower()
    if ct in _PDF_IMAGE:
        raw = get_document_intelligence().extract_text(data, doc.contentType)
        return _split_pages(raw)
    try:
        return _split_pages(data.decode("utf-8", errors="replace"))
    except Exception:
        return []


def guess_role(filename: str, text: str) -> ComponentRole:
    hay = f"{filename}\n{text[:4000]}".lower()
    best: tuple[int, ComponentRole] = (0, ComponentRole.UNKNOWN)
    for role, hints in ROLE_HINTS.items():
        score = sum(hay.count(h.lower()) for h in hints)
        if score > best[0]:
            best = (score, role)
    return best[1]


def guess_doc_type(filename: str, text: str) -> DocumentType:
    hay = f"{filename}\n{text[:2000]}".lower()
    for dtype, hints in DOC_TYPE_HINTS.items():
        if any(h in hay for h in hints):
            return dtype
    return DocumentType.DATASHEET


# ------------------------------------------------------------------- store ----
class DatasheetStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._docs: dict[str, DatasheetDocument] = {}
        self._pages: dict[str, list[dict]] = {}
        self._specs: dict[str, list[ExtractedComponentSpec]] = {}

    def add_doc(self, doc: DatasheetDocument) -> DatasheetDocument:
        with self._lock:
            self._docs[doc.id] = doc
            return doc

    def get_doc(self, doc_id: str) -> DatasheetDocument | None:
        with self._lock:
            return self._docs.get(doc_id)

    def list_docs(self, project_id: str) -> list[DatasheetDocument]:
        with self._lock:
            return [d for d in self._docs.values() if d.projectId == project_id]

    def find_by_hash(self, project_id: str, hash_: str) -> DatasheetDocument | None:
        with self._lock:
            for d in self._docs.values():
                if d.projectId == project_id and d.hash == hash_:
                    return d
            return None

    def set_pages(self, doc_id: str, pages: list[dict]) -> None:
        with self._lock:
            self._pages[doc_id] = pages

    def get_pages(self, doc_id: str) -> list[dict]:
        with self._lock:
            return list(self._pages.get(doc_id, []))

    def set_specs(self, doc_id: str, specs: list[ExtractedComponentSpec]) -> None:
        with self._lock:
            self._specs[doc_id] = specs

    def get_specs(self, doc_id: str) -> list[ExtractedComponentSpec]:
        with self._lock:
            return list(self._specs.get(doc_id, []))

    def find_spec(self, spec_id: str) -> ExtractedComponentSpec | None:
        with self._lock:
            for specs in self._specs.values():
                for s in specs:
                    if s.id == spec_id:
                        return s
            return None

    def parse_status(self, doc_id: str, status: ParseStatus) -> None:
        with self._lock:
            doc = self._docs.get(doc_id)
            if doc:
                doc.parseStatus = status


_store: DatasheetStore | None = None


def get_datasheet_store() -> DatasheetStore:
    global _store
    if _store is None:
        _store = DatasheetStore()
    return _store
