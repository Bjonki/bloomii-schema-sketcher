"""Feedback document parsing, segmentation + storage.

Parses PDFs/images/text via Azure AI Document Intelligence (page numbers) with a
text fallback, then segments the content into individual feedback items. Holds
the in-memory document/segment store. Only user-provided documents are parsed.
"""

from __future__ import annotations

import re
import threading

from ..azure import get_blob_store, get_document_intelligence
from .feedback_doc_types import (
    ClassificationStatus,
    DocumentType,
    FeedbackClassificationOutput,
    FeedbackDocument,
    ParsedFeedbackSegment,
    ParseStatus,
)

_PDF_IMAGE = {"application/pdf", "image/png", "image/jpeg", "image/webp"}

_BULLET_RE = re.compile(r"^\s*(?:[-*•·]|\d+[.)]|\(\d+\)|[a-z][.)])\s+", re.IGNORECASE)
_LABEL_RE = re.compile(r"^\s*(issue|risk|note|comment|concern|suggestion|question|action|blocker|fix|todo|change)\s*[:\-]", re.IGNORECASE)
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9])")


def blob_container_for(project_id: str) -> str:
    safe = project_id.lower().replace("_", "-")
    return f"fb-{safe}"


def store_raw(doc: FeedbackDocument, data: bytes) -> str:
    container = blob_container_for(doc.projectId)
    blob = get_blob_store()
    blob.ensure_container(container)
    return blob.upload(container, f"{doc.hash}-{doc.filename}", data, doc.contentType)


def _split_pages(text: str) -> list[dict]:
    if not text.strip():
        return []
    parts = text.split("\f")
    if len(parts) > 1:
        return [{"pageNumber": i + 1, "text": p} for i, p in enumerate(parts) if p.strip()]
    return [{"pageNumber": 1, "text": text}]


def parse_document(doc: FeedbackDocument, data: bytes) -> list[dict]:
    ct = (doc.contentType or "").split(";")[0].strip().lower()
    if ct in _PDF_IMAGE:
        raw = get_document_intelligence().extract_text(data, doc.contentType)
        return _split_pages(raw)
    try:
        return _split_pages(data.decode("utf-8", errors="replace"))
    except Exception:
        return []


def guess_doc_type(filename: str, text: str) -> DocumentType:
    hay = f"{filename}\n{text[:1500]}".lower()
    if any(w in hay for w in ("from:", "to:", "subject:", "sent:")):
        return DocumentType.EMAIL
    if any(w in hay for w in ("transcript", "[00:", "speaker", "meeting notes")):
        return DocumentType.TRANSCRIPT
    if any(w in hay for w in ("pcb", "layout", "keepout", "trace", "copper")):
        return DocumentType.PCB_NOTES
    if any(w in hay for w in ("firmware", "gpio", "i2c", "adc", "reconnect")):
        return DocumentType.FIRMWARE_NOTES
    if any(w in hay for w in ("manufactur", "assembly", "reflow", "panel", "dfm")):
        return DocumentType.MANUFACTURING_NOTES
    if any(w in hay for w in ("compliance", "fcc", "ce ", "rohs", "certification")):
        return DocumentType.COMPLIANCE_NOTES
    if any(w in hay for w in ("schematic", "net", "pin")):
        return DocumentType.SCHEMATIC_NOTES
    return DocumentType.EXPERT_REVIEW_PDF if filename.lower().endswith(".pdf") else DocumentType.OTHER


def segment_document(doc: FeedbackDocument, pages: list[dict]) -> list[ParsedFeedbackSegment]:
    """Split parsed pages into individual feedback segments."""
    segments: list[ParsedFeedbackSegment] = []
    for page in pages:
        page_no = page.get("pageNumber")
        text = str(page.get("text", ""))
        for idx, chunk in enumerate(_segment_page(text)):
            clean = chunk.strip()
            if len(clean) < 8:
                continue
            segments.append(
                ParsedFeedbackSegment(
                    documentId=doc.id,
                    projectId=doc.projectId,
                    text=clean,
                    pageNumber=page_no,
                    sourceLocation=f"page {page_no}, item {idx + 1}" if page_no else f"item {idx + 1}",
                )
            )
    return segments


def _segment_page(text: str) -> list[str]:
    lines = text.splitlines()
    # If the page uses bullets/numbered/labelled items, split on those.
    bulleted = [ln for ln in lines if _BULLET_RE.match(ln) or _LABEL_RE.match(ln)]
    if len(bulleted) >= 2:
        items: list[str] = []
        current: list[str] = []
        for ln in lines:
            if _BULLET_RE.match(ln) or _LABEL_RE.match(ln):
                if current:
                    items.append(" ".join(current).strip())
                current = [_BULLET_RE.sub("", ln).strip()]
            elif ln.strip():
                current.append(ln.strip())
            else:
                if current:
                    items.append(" ".join(current).strip())
                    current = []
        if current:
            items.append(" ".join(current).strip())
        return [i for i in items if i]

    # Otherwise split into paragraphs, then long paragraphs into sentences.
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    out: list[str] = []
    for p in paragraphs:
        collapsed = " ".join(p.split())
        if len(collapsed) > 400:
            out.extend(s.strip() for s in _SENTENCE_SPLIT.split(collapsed) if s.strip())
        else:
            out.append(collapsed)
    return out


# ------------------------------------------------------------------- store ----
class FeedbackDocStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._docs: dict[str, FeedbackDocument] = {}
        self._segments: dict[str, list[ParsedFeedbackSegment]] = {}
        self._outputs: dict[str, FeedbackClassificationOutput] = {}

    def add_doc(self, doc: FeedbackDocument) -> FeedbackDocument:
        with self._lock:
            self._docs[doc.id] = doc
            return doc

    def get_doc(self, doc_id: str) -> FeedbackDocument | None:
        with self._lock:
            return self._docs.get(doc_id)

    def list_docs(self, project_id: str) -> list[FeedbackDocument]:
        with self._lock:
            return [d for d in self._docs.values() if d.projectId == project_id]

    def find_by_hash(self, project_id: str, hash_: str) -> FeedbackDocument | None:
        with self._lock:
            for d in self._docs.values():
                if d.projectId == project_id and d.hash == hash_:
                    return d
            return None

    def set_segments(self, doc_id: str, segments: list[ParsedFeedbackSegment]) -> None:
        with self._lock:
            self._segments[doc_id] = segments

    def get_segments(self, doc_id: str) -> list[ParsedFeedbackSegment]:
        with self._lock:
            return list(self._segments.get(doc_id, []))

    def set_output(self, doc_id: str, output: FeedbackClassificationOutput) -> None:
        with self._lock:
            self._outputs[doc_id] = output

    def get_output(self, doc_id: str) -> FeedbackClassificationOutput | None:
        with self._lock:
            return self._outputs.get(doc_id)

    def parse_status(self, doc_id: str, status: ParseStatus) -> None:
        with self._lock:
            doc = self._docs.get(doc_id)
            if doc:
                doc.parseStatus = status

    def classification_status(self, doc_id: str, status: ClassificationStatus) -> None:
        with self._lock:
            doc = self._docs.get(doc_id)
            if doc:
                doc.classificationStatus = status


_store: FeedbackDocStore | None = None


def get_feedback_doc_store() -> FeedbackDocStore:
    global _store
    if _store is None:
        _store = FeedbackDocStore()
    return _store
