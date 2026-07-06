"""Knowledge ingestion pipeline.

parse -> chunk -> embed -> index. Includes the in-memory knowledge store for
artifacts + chunks (project-scoped). Enforces filename sanitization, content
type allow-list and size limits. Idempotent: re-ingesting replaces the same
chunk ids.

Copyright/access: callers are responsible for only ingesting documents the user
owns / uploaded / is allowed to use. Nothing is fetched from the internet here.
"""

from __future__ import annotations

import hashlib
import os
import re
import threading

from ..azure import get_blob_store, get_document_intelligence
from ..config import get_settings
from .chunking import ChunkDraft, chunk_artifact
from .embedding import embed_texts
from .knowledge_types import (
    EmbeddingStatus,
    IndexStatus,
    IngestResult,
    KnowledgeArtifact,
    KnowledgeArtifactType,
    KnowledgeChunk,
    ParseStatus,
    SearchDocument,
    SourceCitation,
    gen_id,
)
from .search_index import get_knowledge_index

# Content types we accept for the hardware knowledge lake.
ALLOWED_CONTENT_TYPES = {
    "text/plain",
    "text/markdown",
    "text/x-markdown",
    "text/csv",
    "application/csv",
    "application/json",
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/octet-stream",
}

_PDF_IMAGE = {"application/pdf", "image/png", "image/jpeg", "image/webp"}
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(name: str) -> str:
    """Strip paths and unsafe characters from an uploaded filename."""
    base = os.path.basename(name or "upload.bin").strip()
    base = base.replace("\x00", "")
    base = _SAFE_NAME_RE.sub("_", base)
    base = base.lstrip(".") or "upload.bin"
    return base[:180]


def is_allowed_content_type(content_type: str) -> bool:
    return (content_type or "").split(";")[0].strip().lower() in ALLOWED_CONTENT_TYPES


# --------------------------------------------------------------------- store --
class KnowledgeStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._artifacts: dict[str, KnowledgeArtifact] = {}
        self._chunks: dict[str, list[KnowledgeChunk]] = {}

    def add_artifact(self, artifact: KnowledgeArtifact) -> KnowledgeArtifact:
        with self._lock:
            self._artifacts[artifact.id] = artifact
            return artifact

    def get_artifact(self, artifact_id: str) -> KnowledgeArtifact | None:
        with self._lock:
            return self._artifacts.get(artifact_id)

    def list_artifacts(self, project_id: str) -> list[KnowledgeArtifact]:
        with self._lock:
            return [a for a in self._artifacts.values() if a.projectId == project_id]

    def find_by_hash(self, project_id: str, hash_: str) -> KnowledgeArtifact | None:
        with self._lock:
            for a in self._artifacts.values():
                if a.projectId == project_id and a.hash == hash_:
                    return a
            return None

    def set_chunks(self, artifact_id: str, chunks: list[KnowledgeChunk]) -> None:
        with self._lock:
            self._chunks[artifact_id] = chunks

    def get_chunks(self, artifact_id: str) -> list[KnowledgeChunk]:
        with self._lock:
            return list(self._chunks.get(artifact_id, []))

    def delete_artifact(self, artifact_id: str) -> KnowledgeArtifact | None:
        with self._lock:
            self._chunks.pop(artifact_id, None)
            return self._artifacts.pop(artifact_id, None)


_store: KnowledgeStore | None = None


def get_knowledge_store() -> KnowledgeStore:
    global _store
    if _store is None:
        _store = KnowledgeStore()
    return _store


# ------------------------------------------------------------------ helpers ---
def content_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:32]


def blob_container_for(project_id: str) -> str:
    safe = project_id.lower().replace("_", "-")
    return f"kb-{safe}"


def store_raw_artifact(project_id: str, artifact: KnowledgeArtifact, data: bytes) -> str:
    container = blob_container_for(project_id)
    blob = get_blob_store()
    blob.ensure_container(container)
    blob_name = f"{artifact.revisionId or 'norev'}/{artifact.hash}-{artifact.filename}"
    return blob.upload(container, blob_name, data, artifact.contentType)


# ------------------------------------------------------------------- parse ----
def parse_artifact(artifact: KnowledgeArtifact, data: bytes) -> tuple[str, list[dict]]:
    """Return (text, pages). Markdown/JSON/CSV parse directly; PDF/image use
    Document Intelligence when configured (with page numbers + tables)."""
    ct = (artifact.contentType or "").split(";")[0].strip().lower()
    if ct in _PDF_IMAGE:
        di = get_document_intelligence()
        raw = di.extract_text(data, artifact.contentType)
        pages = _split_di_pages(raw)
        return raw, pages
    # Text-like: decode directly.
    try:
        return data.decode("utf-8", errors="replace"), []
    except Exception:
        return "", []


def _split_di_pages(text: str) -> list[dict]:
    """Best-effort page split for Document Intelligence 'read' output.

    The prebuilt-read content is returned as one string; we keep it as a single
    page when we cannot detect page breaks. Structured page/table extraction can
    be layered in when a layout model is configured.
    """
    if not text.strip():
        return []
    # Some DI outputs include form-feed page separators.
    parts = text.split("\f")
    if len(parts) > 1:
        return [{"pageNumber": i + 1, "text": p, "tables": []} for i, p in enumerate(parts) if p.strip()]
    return [{"pageNumber": 1, "text": text, "tables": []}]


# ------------------------------------------------------------------ ingest ----
def ingest_artifact(artifact: KnowledgeArtifact, data: bytes | None = None) -> IngestResult:
    """Full ingestion for one artifact. Idempotent per chunk id."""
    store = get_knowledge_store()
    index = get_knowledge_index()
    settings = get_settings()

    artifact.parseStatus = ParseStatus.PARSING
    artifact.indexStatus = IndexStatus.INDEXING
    store.add_artifact(artifact)

    try:
        if data is None:
            container = blob_container_for(artifact.projectId)
            blob_name = f"{artifact.revisionId or 'norev'}/{artifact.hash}-{artifact.filename}"
            data = get_blob_store().download(container, blob_name)

        text, pages = parse_artifact(artifact, data)
        drafts: list[ChunkDraft] = chunk_artifact(
            content_type=artifact.contentType,
            artifact_type=artifact.artifactType,
            text=text,
            pages=pages,
            filename=artifact.filename,
        )
        tables_extracted = sum(len(p.get("tables", [])) for p in pages)
        artifact.parseStatus = ParseStatus.PARSED

        if not drafts:
            artifact.chunkCount = 0
            artifact.indexStatus = IndexStatus.INDEXED
            store.add_artifact(artifact)
            store.set_chunks(artifact.id, [])
            return IngestResult(
                artifactId=artifact.id,
                parseStatus=ParseStatus.PARSED,
                indexStatus=IndexStatus.INDEXED,
                chunkCount=0,
                embeddedChunks=0,
                tablesExtracted=tables_extracted,
            )

        # Embed all chunk texts (backend only).
        texts = [d.text for d in drafts]
        vectors, embed_status = embed_texts(texts)

        # Ensure the index exists (best effort) with the right vector dim.
        vector_dim = len(vectors[0]) if vectors else 1536
        index_name = index.index_name(artifact.projectId)
        index.ensure_index(index_name, vector_dim=vector_dim)

        chunks: list[KnowledgeChunk] = []
        search_docs: list[SearchDocument] = []
        title = f"{artifact.artifactType.value}: {artifact.filename}"
        for i, draft in enumerate(drafts):
            chunk_id = f"{artifact.id}-{i}"
            citation = SourceCitation(
                artifactId=artifact.id,
                filename=artifact.filename,
                artifactType=artifact.artifactType,
                sectionTitle=draft.sectionTitle,
                pageNumber=draft.pageNumber,
                revisionId=artifact.revisionId,
            )
            chunks.append(
                KnowledgeChunk(
                    id=chunk_id,
                    artifactId=artifact.id,
                    projectId=artifact.projectId,
                    chunkIndex=i,
                    text=draft.text,
                    sectionTitle=draft.sectionTitle,
                    pageNumber=draft.pageNumber,
                    tokenCount=draft.tokenCount,
                    embeddingStatus=embed_status if vectors else EmbeddingStatus.FAILED,
                    metadata={**artifact.metadata, **draft.metadata},
                    sourceCitation=citation,
                )
            )
            search_docs.append(
                SearchDocument(
                    id=chunk_id,
                    projectId=artifact.projectId,
                    artifactId=artifact.id,
                    revisionId=artifact.revisionId,
                    artifactType=artifact.artifactType,
                    title=title,
                    chunkText=draft.text,
                    sectionTitle=draft.sectionTitle,
                    pageNumber=draft.pageNumber,
                    tags=artifact.tags,
                    vector=vectors[i] if i < len(vectors) else [],
                    metadata={"source": artifact.source.value},
                )
            )

        # Cost/size guard: cap indexed chunks per artifact.
        max_chunks = settings.max_ingestion_files_per_job * 20
        search_docs = search_docs[:max_chunks]
        chunks = chunks[:max_chunks]

        index.upsert(index_name, search_docs)
        store.set_chunks(artifact.id, chunks)

        artifact.chunkCount = len(chunks)
        artifact.indexStatus = IndexStatus.INDEXED
        store.add_artifact(artifact)

        embedded = sum(1 for c in chunks if c.embeddingStatus in (EmbeddingStatus.EMBEDDED, EmbeddingStatus.FALLBACK))
        return IngestResult(
            artifactId=artifact.id,
            parseStatus=ParseStatus.PARSED,
            indexStatus=IndexStatus.INDEXED,
            chunkCount=len(chunks),
            embeddedChunks=embedded,
            tablesExtracted=tables_extracted,
        )
    except Exception as exc:  # noqa: BLE001
        artifact.parseStatus = ParseStatus.FAILED if artifact.parseStatus != ParseStatus.PARSED else artifact.parseStatus
        artifact.indexStatus = IndexStatus.FAILED
        store.add_artifact(artifact)
        return IngestResult(
            artifactId=artifact.id,
            parseStatus=artifact.parseStatus,
            indexStatus=IndexStatus.FAILED,
            chunkCount=0,
            embeddedChunks=0,
            tablesExtracted=0,
            error=str(exc),
        )


def reindex_project(project_id: str) -> list[IngestResult]:
    """Re-run ingestion for every artifact in a project (idempotent)."""
    store = get_knowledge_store()
    results = []
    for artifact in store.list_artifacts(project_id):
        results.append(ingest_artifact(artifact, data=None))
    return results


def delete_artifact(artifact_id: str) -> bool:
    store = get_knowledge_store()
    artifact = store.get_artifact(artifact_id)
    if artifact is None:
        return False
    index = get_knowledge_index()
    index.delete_artifact(index.index_name(artifact.projectId), artifact_id)
    store.delete_artifact(artifact_id)
    return True
