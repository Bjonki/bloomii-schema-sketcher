"""Azure AI Search client (hybrid + vector retrieval).

Provides an index-per-project retrieval surface. When AI Search is not
configured, an in-memory keyword search over ingested chunks is used so RAG
still returns grounded citations in local-first mode.
"""

from __future__ import annotations

from typing import Any

from ..config import get_settings
from .credentials import get_credential


class SearchIndex:
    """Thin wrapper around one project's search index (or local fallback)."""

    def __init__(self) -> None:
        self.settings = get_settings()
        # Local fallback store: index_name -> list[chunk dict]
        self._local: dict[str, list[dict[str, Any]]] = {}

    @property
    def configured(self) -> bool:
        return self.settings.search_configured

    def index_name(self, project_id: str) -> str:
        safe = project_id.lower().replace("_", "-")
        return f"{self.settings.azure_ai_search_index_prefix}-{safe}"

    def _client(self, index_name: str) -> Any | None:
        if not self.configured:
            return None
        cred = get_credential()
        if cred is None:
            return None
        try:
            from azure.search.documents import SearchClient  # type: ignore

            return SearchClient(
                endpoint=self.settings.azure_ai_search_endpoint,
                index_name=index_name,
                credential=cred,
            )
        except ImportError:
            return None

    def upsert_chunks(self, index_name: str, chunks: list[dict[str, Any]]) -> int:
        """Index chunks. Each chunk: {id, artifactId, filename, content, ...}."""
        client = self._client(index_name)
        if client is None:
            self._local.setdefault(index_name, [])
            existing = {c["id"] for c in self._local[index_name]}
            for c in chunks:
                if c["id"] not in existing:  # idempotent upsert by id
                    self._local[index_name].append(c)
            return len(chunks)
        client.upload_documents(documents=chunks)
        return len(chunks)

    def search(self, index_name: str, query: str, top: int) -> list[dict[str, Any]]:
        client = self._client(index_name)
        if client is None:
            return self._local_search(index_name, query, top)
        try:
            results = client.search(search_text=query, top=top)
            return [dict(r) for r in results]
        except Exception:
            return self._local_search(index_name, query, top)

    def _local_search(self, index_name: str, query: str, top: int) -> list[dict[str, Any]]:
        terms = [t for t in query.lower().split() if len(t) > 2]
        scored: list[tuple[float, dict[str, Any]]] = []
        for chunk in self._local.get(index_name, []):
            text = str(chunk.get("content", "")).lower()
            score = sum(text.count(term) for term in terms)
            if score > 0:
                scored.append((float(score), chunk))
        scored.sort(key=lambda x: x[0], reverse=True)
        out: list[dict[str, Any]] = []
        for score, chunk in scored[:top]:
            item = dict(chunk)
            item["@search.score"] = score
            out.append(item)
        return out


_index: SearchIndex | None = None


def get_search_index() -> SearchIndex:
    global _index
    if _index is None:
        _index = SearchIndex()
    return _index
