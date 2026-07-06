"""Retrieval: scope resolution + hybrid search over the knowledge index.

Always project-scoped. Translates a RagScope into concrete search filters and
returns citation-carrying chunks.
"""

from __future__ import annotations

from .embedding import embed_query
from .knowledge_types import (
    DATASHEET_TYPES,
    INTERNAL_ARTIFACT_TYPES,
    KnowledgeArtifactType,
    RagScope,
    RetrievedChunk,
    SearchFilters,
    SearchRequest,
    SearchResponse,
    SourceCitation,
)
from .ingestion_pipeline import get_knowledge_store
from .search_index import get_knowledge_index

_SCOPE_TYPES: dict[RagScope, set[KnowledgeArtifactType]] = {
    RagScope.DATASHEETS_ONLY: set(DATASHEET_TYPES),
    RagScope.INTERNAL_ARTIFACTS_ONLY: set(INTERNAL_ARTIFACT_TYPES),
    RagScope.EXPERT_FEEDBACK_ONLY: {KnowledgeArtifactType.EXPERT_FEEDBACK},
    RagScope.FMEA_TESTS_ONLY: {KnowledgeArtifactType.FMEA, KnowledgeArtifactType.TEST_PLAN, KnowledgeArtifactType.BRINGUP_LOG},
    RagScope.COMPONENTS_ONLY: {
        KnowledgeArtifactType.COMPONENT_MAPPING,
        KnowledgeArtifactType.BOM,
        KnowledgeArtifactType.DATASHEET,
        KnowledgeArtifactType.SENSOR_DOC,
        KnowledgeArtifactType.CONNECTOR_DATASHEET,
        KnowledgeArtifactType.REGULATOR_DATASHEET,
        KnowledgeArtifactType.ESP32_MODULE_DOC,
    },
    RagScope.MANUFACTURING_ONLY: {
        KnowledgeArtifactType.MANUFACTURING_GUIDELINE,
        KnowledgeArtifactType.PCB_CONSTRAINTS,
        KnowledgeArtifactType.COMPLIANCE_NOTES,
        KnowledgeArtifactType.COMPLIANCE_ADVISOR_NOTE,
        KnowledgeArtifactType.ENCLOSURE_MATERIAL_NOTE,
    },
}


def resolve_scope_filters(
    scope: RagScope, base: SearchFilters, revision_id: str | None
) -> SearchFilters:
    """Merge a RagScope into concrete search filters (project scope added later)."""
    filters = SearchFilters(
        artifactTypes=list(base.artifactTypes),
        revisionId=base.revisionId,
        tags=list(base.tags),
    )
    scope_types = _SCOPE_TYPES.get(scope)
    if scope_types and not filters.artifactTypes:
        filters.artifactTypes = sorted(scope_types, key=lambda t: t.value)
    if scope == RagScope.CURRENT_REVISION and not filters.revisionId:
        filters.revisionId = revision_id
    # ALL_REVISIONS / CUSTOM: no revision constraint unless explicitly provided.
    return filters


def search_knowledge(req: SearchRequest) -> SearchResponse:
    index = get_knowledge_index()
    store = get_knowledge_store()
    index_name = index.index_name(req.projectId)

    query_vector = None
    if req.mode in ("vector", "hybrid"):
        query_vector, _ = embed_query(req.query)

    raw, used_vector, used_semantic = index.search(
        index_name,
        project_id=req.projectId,
        query=req.query,
        query_vector=query_vector,
        top=req.topK,
        mode=req.mode,
        filters=req.filters,
    )

    results: list[RetrievedChunk] = []
    for doc in raw:
        artifact = store.get_artifact(str(doc.get("artifactId", "")))
        filename = artifact.filename if artifact else str(doc.get("title", "unknown"))
        try:
            atype = KnowledgeArtifactType(doc.get("artifactType", "other"))
        except ValueError:
            atype = KnowledgeArtifactType.OTHER
        section = doc.get("sectionTitle") or None
        page = doc.get("pageNumber") or None
        page_int = int(page) if page else None
        citation = SourceCitation(
            artifactId=str(doc.get("artifactId", "")),
            filename=filename,
            artifactType=atype,
            sectionTitle=section,
            pageNumber=page_int,
            revisionId=str(doc.get("revisionId", "")),
        )
        results.append(
            RetrievedChunk(
                id=str(doc.get("id", "")),
                artifactId=str(doc.get("artifactId", "")),
                artifactType=atype,
                filename=filename,
                title=str(doc.get("title", "")),
                sectionTitle=section,
                pageNumber=page_int,
                revisionId=str(doc.get("revisionId", "")),
                text=str(doc.get("chunkText", "")),
                score=float(doc.get("score", 0.0)),
                citation=citation,
            )
        )

    return SearchResponse(
        results=results,
        mode=req.mode,
        usedVector=used_vector,
        usedSemanticRerank=used_semantic,
    )
