"""Document parsing helpers for ingestion.

Turns raw artifact bytes into clean text (via Document Intelligence for PDFs /
datasheets, or a plain-text fallback) and chunks it for indexing.
"""

from __future__ import annotations

from ..azure import get_document_intelligence
from ..models import CloudArtifact


def parse_artifact_text(artifact: CloudArtifact, data: bytes) -> str:
    """Extract text from an artifact's bytes."""
    di = get_document_intelligence()
    return di.extract_text(data, artifact.contentType)


def chunk_text(text: str, *, chunk_chars: int = 1200, overlap: int = 150) -> list[str]:
    """Split text into overlapping chunks for retrieval indexing."""
    text = text.strip()
    if not text:
        return []
    if len(text) <= chunk_chars:
        return [text]
    chunks: list[str] = []
    start = 0
    n = len(text)
    while start < n:
        end = min(n, start + chunk_chars)
        chunks.append(text[start:end])
        if end >= n:
            break
        start = end - overlap
    return chunks


def build_index_documents(artifact: CloudArtifact, chunks: list[str]) -> list[dict]:
    """Shape chunks into search index documents (idempotent ids)."""
    docs: list[dict] = []
    for i, chunk in enumerate(chunks):
        docs.append(
            {
                "id": f"{artifact.id}-{i}",
                "artifactId": artifact.id,
                "projectId": artifact.projectId,
                "filename": artifact.filename,
                "artifactType": artifact.artifactType.value,
                "sourceRevision": artifact.sourceRevision,
                "chunkIndex": i,
                "content": chunk,
            }
        )
    return docs
