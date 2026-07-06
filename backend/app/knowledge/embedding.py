"""Embeddings for the knowledge lake.

Embeddings are generated ONLY in the backend, via Azure OpenAI when configured,
otherwise via a deterministic offline fallback so retrieval still works locally.
Never exposed to the frontend.
"""

from __future__ import annotations

from ..azure import get_openai_client
from .knowledge_types import EmbeddingStatus


def embed_texts(texts: list[str]) -> tuple[list[list[float]], EmbeddingStatus]:
    """Return (vectors, status). Batches through the Azure OpenAI client."""
    if not texts:
        return [], EmbeddingStatus.EMBEDDED
    client = get_openai_client()
    vectors = client.embed(texts)
    status = EmbeddingStatus.EMBEDDED if client.configured else EmbeddingStatus.FALLBACK
    return vectors, status


def embed_query(text: str) -> tuple[list[float], EmbeddingStatus]:
    vectors, status = embed_texts([text])
    return (vectors[0] if vectors else []), status


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a) ** 0.5
    nb = sum(y * y for y in b) ** 0.5
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)
