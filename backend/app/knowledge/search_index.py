"""Azure AI Search index for the knowledge lake.

Manages a hardware knowledge index (one per project by default). Supports
vector, keyword and hybrid search with project/revision/type filters and
optional semantic reranking. Falls back to an in-memory hybrid search when
Azure AI Search is not configured, so retrieval + citations work offline.

Security: every query is ALWAYS filtered by projectId — no cross-project leakage.
"""

from __future__ import annotations

from typing import Any

from ..config import get_settings
from ..azure.credentials import get_credential
from .embedding import cosine_similarity
from .knowledge_types import KnowledgeArtifactType, SearchDocument, SearchFilters


class KnowledgeSearchIndex:
    def __init__(self) -> None:
        self.settings = get_settings()
        # Local fallback: index_name -> list[dict]
        self._local: dict[str, list[dict[str, Any]]] = {}

    @property
    def configured(self) -> bool:
        return self.settings.search_configured

    @property
    def semantic_configured(self) -> bool:
        # Semantic reranking is opt-in; enabled when search is configured.
        return self.configured

    def index_name(self, project_id: str) -> str:
        safe = project_id.lower().replace("_", "-")
        return f"{self.settings.azure_ai_search_index_prefix}-kb-{safe}"

    # ---------------------------------------------------------------- client --
    def _search_client(self, index_name: str) -> Any | None:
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

    def _index_client(self) -> Any | None:
        if not self.configured:
            return None
        cred = get_credential()
        if cred is None:
            return None
        try:
            from azure.search.documents.indexes import SearchIndexClient  # type: ignore

            return SearchIndexClient(endpoint=self.settings.azure_ai_search_endpoint, credential=cred)
        except ImportError:
            return None

    # ----------------------------------------------------------- index mgmt ---
    def ensure_index(self, index_name: str, vector_dim: int = 1536) -> bool:
        """Create the index (vector + semantic) if it does not exist.

        Returns True when a real Azure index is ensured, False for local mode.
        """
        client = self._index_client()
        if client is None:
            self._local.setdefault(index_name, [])
            return False
        try:
            from azure.search.documents.indexes.models import (  # type: ignore
                HnswAlgorithmConfiguration,
                SearchableField,
                SearchField,
                SearchFieldDataType,
                SearchIndex,
                SemanticConfiguration,
                SemanticField,
                SemanticPrioritizedFields,
                SemanticSearch,
                SimpleField,
                VectorSearch,
                VectorSearchProfile,
            )

            fields = [
                SimpleField(name="id", type=SearchFieldDataType.String, key=True),
                SimpleField(name="projectId", type=SearchFieldDataType.String, filterable=True),
                SimpleField(name="artifactId", type=SearchFieldDataType.String, filterable=True),
                SimpleField(name="revisionId", type=SearchFieldDataType.String, filterable=True),
                SimpleField(name="artifactType", type=SearchFieldDataType.String, filterable=True, facetable=True),
                SearchableField(name="title", type=SearchFieldDataType.String),
                SearchableField(name="chunkText", type=SearchFieldDataType.String),
                SearchableField(name="sectionTitle", type=SearchFieldDataType.String),
                SimpleField(name="pageNumber", type=SearchFieldDataType.Int32, filterable=True),
                SearchableField(
                    name="tags",
                    type=SearchFieldDataType.Collection(SearchFieldDataType.String),
                    filterable=True,
                ),
                SearchField(
                    name="vector",
                    type=SearchFieldDataType.Collection(SearchFieldDataType.Single),
                    searchable=True,
                    vector_search_dimensions=vector_dim,
                    vector_search_profile_name="bloomii-vector-profile",
                ),
                SimpleField(name="metadata", type=SearchFieldDataType.String),
                SimpleField(name="createdAt", type=SearchFieldDataType.DateTimeOffset, filterable=True, sortable=True),
            ]
            vector_search = VectorSearch(
                algorithms=[HnswAlgorithmConfiguration(name="bloomii-hnsw")],
                profiles=[VectorSearchProfile(name="bloomii-vector-profile", algorithm_configuration_name="bloomii-hnsw")],
            )
            semantic = SemanticSearch(
                configurations=[
                    SemanticConfiguration(
                        name="bloomii-semantic",
                        prioritized_fields=SemanticPrioritizedFields(
                            title_field=SemanticField(field_name="title"),
                            content_fields=[SemanticField(field_name="chunkText")],
                            keywords_fields=[SemanticField(field_name="tags")],
                        ),
                    )
                ]
            )
            index = SearchIndex(
                name=index_name,
                fields=fields,
                vector_search=vector_search,
                semantic_search=semantic,
            )
            client.create_or_update_index(index)
            return True
        except Exception:
            self._local.setdefault(index_name, [])
            return False

    # ------------------------------------------------------------- upsert -----
    def upsert(self, index_name: str, docs: list[SearchDocument]) -> int:
        client = self._search_client(index_name)
        payload = [self._to_doc(d) for d in docs]
        if client is None:
            store = self._local.setdefault(index_name, [])
            existing = {d["id"]: i for i, d in enumerate(store)}
            for d in payload:
                if d["id"] in existing:  # idempotent upsert by id
                    store[existing[d["id"]]] = d
                else:
                    store.append(d)
            return len(payload)
        client.merge_or_upload_documents(documents=payload)
        return len(payload)

    def delete_artifact(self, index_name: str, artifact_id: str) -> int:
        client = self._search_client(index_name)
        if client is None:
            store = self._local.get(index_name, [])
            before = len(store)
            self._local[index_name] = [d for d in store if d.get("artifactId") != artifact_id]
            return before - len(self._local[index_name])
        # Fetch ids for the artifact then delete.
        try:
            hits = client.search(search_text="*", filter=f"artifactId eq '{artifact_id}'", select=["id"], top=1000)
            ids = [{"id": h["id"]} for h in hits]
            if ids:
                client.delete_documents(documents=ids)
            return len(ids)
        except Exception:
            return 0

    @staticmethod
    def _to_doc(d: SearchDocument) -> dict[str, Any]:
        return {
            "id": d.id,
            "projectId": d.projectId,
            "artifactId": d.artifactId,
            "revisionId": d.revisionId,
            "artifactType": d.artifactType.value,
            "title": d.title,
            "chunkText": d.chunkText,
            "sectionTitle": d.sectionTitle or "",
            "pageNumber": d.pageNumber or 0,
            "tags": d.tags,
            "vector": d.vector,
            "metadata": _json_dump(d.metadata),
            "createdAt": d.createdAt,
        }

    # ------------------------------------------------------------- search -----
    def search(
        self,
        index_name: str,
        *,
        project_id: str,
        query: str,
        query_vector: list[float] | None,
        top: int,
        mode: str,
        filters: SearchFilters,
    ) -> tuple[list[dict[str, Any]], bool, bool]:
        """Return (results, used_vector, used_semantic). Always project-scoped."""
        client = self._search_client(index_name)
        if client is None:
            return self._local_search(index_name, project_id, query, query_vector, top, mode, filters)
        return self._azure_search(client, project_id, query, query_vector, top, mode, filters)

    def _build_filter(self, project_id: str, filters: SearchFilters) -> str:
        clauses = [f"projectId eq '{_esc(project_id)}'"]  # mandatory project scope
        if filters.revisionId:
            clauses.append(f"revisionId eq '{_esc(filters.revisionId)}'")
        if filters.artifactTypes:
            type_clauses = " or ".join(f"artifactType eq '{t.value}'" for t in filters.artifactTypes)
            clauses.append(f"({type_clauses})")
        if filters.tags:
            tag_clauses = " or ".join(f"tags/any(t: t eq '{_esc(tag)}')" for tag in filters.tags)
            clauses.append(f"({tag_clauses})")
        return " and ".join(clauses)

    def _azure_search(self, client, project_id, query, query_vector, top, mode, filters):  # noqa: ANN001
        filter_str = self._build_filter(project_id, filters)
        used_vector = False
        used_semantic = False
        kwargs: dict[str, Any] = {"filter": filter_str, "top": top, "select": [
            "id", "projectId", "artifactId", "revisionId", "artifactType",
            "title", "chunkText", "sectionTitle", "pageNumber", "tags", "metadata",
        ]}
        if mode in ("vector", "hybrid") and query_vector:
            try:
                from azure.search.documents.models import VectorizedQuery  # type: ignore

                kwargs["vector_queries"] = [
                    VectorizedQuery(vector=query_vector, k_nearest_neighbors=top, fields="vector")
                ]
                used_vector = True
            except ImportError:
                pass
        if mode in ("keyword", "hybrid"):
            kwargs["search_text"] = query
        if self.semantic_configured and mode == "hybrid":
            try:
                kwargs["query_type"] = "semantic"
                kwargs["semantic_configuration_name"] = "bloomii-semantic"
                used_semantic = True
            except Exception:
                used_semantic = False
        try:
            results = client.search(**kwargs)
            docs = []
            for r in results:
                item = dict(r)
                item["score"] = float(r.get("@search.score", 0.0))
                docs.append(item)
            return docs, used_vector, used_semantic
        except Exception:
            # Fall back to keyword-only if a hybrid/semantic call fails.
            try:
                results = client.search(search_text=query, filter=filter_str, top=top)
                return [dict(r) | {"score": float(r.get("@search.score", 0.0))} for r in results], False, False
            except Exception:
                return [], False, False

    def _local_search(self, index_name, project_id, query, query_vector, top, mode, filters):  # noqa: ANN001
        store = self._local.get(index_name, [])
        terms = [t for t in query.lower().split() if len(t) > 2]
        used_vector = bool(query_vector) and mode in ("vector", "hybrid")
        scored: list[tuple[float, dict[str, Any]]] = []
        for doc in store:
            if doc.get("projectId") != project_id:  # hard project scope
                continue
            if not _passes_filters(doc, filters):
                continue
            text = f"{doc.get('title','')} {doc.get('sectionTitle','')} {doc.get('chunkText','')}".lower()
            kw = sum(text.count(t) for t in terms)
            vec_score = 0.0
            if used_vector and doc.get("vector"):
                vec_score = cosine_similarity(query_vector or [], doc["vector"])
            if mode == "vector":
                score = vec_score
            elif mode == "keyword":
                score = float(kw)
            else:  # hybrid — normalize keyword to 0..1-ish and blend
                score = 0.6 * vec_score + 0.4 * min(1.0, kw / 5.0)
            if score > 0:
                scored.append((score, doc))
        scored.sort(key=lambda x: x[0], reverse=True)
        out = []
        for score, doc in scored[:top]:
            item = dict(doc)
            item["score"] = round(score, 4)
            out.append(item)
        return out, used_vector, False


def _passes_filters(doc: dict[str, Any], filters: SearchFilters) -> bool:
    if filters.revisionId and doc.get("revisionId") != filters.revisionId:
        return False
    if filters.artifactTypes:
        allowed = {t.value for t in filters.artifactTypes}
        if doc.get("artifactType") not in allowed:
            return False
    if filters.tags:
        doc_tags = set(doc.get("tags", []))
        if not (set(filters.tags) & doc_tags):
            return False
    return True


def _esc(value: str) -> str:
    return value.replace("'", "''")


def _json_dump(obj: Any) -> str:
    import json

    try:
        return json.dumps(obj)
    except Exception:
        return "{}"


_index: KnowledgeSearchIndex | None = None


def get_knowledge_index() -> KnowledgeSearchIndex:
    global _index
    if _index is None:
        _index = KnowledgeSearchIndex()
    return _index


# Convenience for callers that only need the artifact-type union in filters.
__all__ = ["KnowledgeSearchIndex", "get_knowledge_index", "KnowledgeArtifactType"]
