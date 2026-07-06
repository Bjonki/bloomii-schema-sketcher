"""Hardware Knowledge Lake + RAG routes.

Project-scoped, audited, hardware-only. Uploads are sanitized, size- and
content-type-limited. RAG queries are always audited.
"""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, UploadFile

from ..auth import Principal, get_principal
from ..config import get_settings
from ..knowledge import (
    ArtifactSource,
    IndexStatusModel,
    IngestResult,
    KnowledgeArtifact,
    KnowledgeArtifactType,
    KnowledgeChunk,
    ParseStatus,
    RagAnswer,
    RagQuery,
    SearchRequest,
    SearchResponse,
    content_hash,
    delete_artifact,
    get_knowledge_index,
    get_knowledge_store,
    ingest_artifact,
    is_allowed_content_type,
    reindex_project,
    run_rag,
    sanitize_filename,
    search_knowledge,
    store_raw_artifact,
)
from ..services import get_audit_service, get_project_service

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _require_artifact(artifact_id: str) -> KnowledgeArtifact:
    artifact = get_knowledge_store().get_artifact(artifact_id)
    if artifact is None:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return artifact


# ------------------------------------------------------------------ upload ----
@router.post("/knowledge/artifacts/upload", response_model=KnowledgeArtifact)
async def upload_artifact(
    background: BackgroundTasks,
    file: UploadFile,
    project_id: str = Form(...),
    artifact_type: str = Form(default=KnowledgeArtifactType.OTHER.value),
    source: str = Form(default=ArtifactSource.UPLOADED.value),
    revision_id: str = Form(default=""),
    tags: str = Form(default=""),
    auto_ingest: bool = Form(default=True),
    principal: Principal = Depends(get_principal),
) -> KnowledgeArtifact:
    _require_project(project_id)
    settings = get_settings()

    content_type = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    if not is_allowed_content_type(content_type):
        raise HTTPException(status_code=415, detail=f"Unsupported content type: {content_type}")

    data = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_mb} MB limit.")
    # TODO(security): virus-scan hook — scan `data` here before persisting.

    try:
        atype = KnowledgeArtifactType(artifact_type)
    except ValueError:
        atype = KnowledgeArtifactType.OTHER
    try:
        asource = ArtifactSource(source)
    except ValueError:
        asource = ArtifactSource.UPLOADED

    filename = sanitize_filename(file.filename or "upload.bin")
    digest = content_hash(data)
    store = get_knowledge_store()

    existing = store.find_by_hash(project_id, digest)
    if existing is not None:
        return existing  # idempotent — same content already in the lake

    artifact = KnowledgeArtifact(
        projectId=project_id,
        artifactType=atype,
        filename=filename,
        contentType=content_type,
        source=asource,
        hash=digest,
        revisionId=revision_id,
        tags=[t.strip() for t in tags.split(",") if t.strip()],
        parseStatus=ParseStatus.NOT_PARSED,
    )
    artifact.blobPath = store_raw_artifact(project_id, artifact, data)
    store.add_artifact(artifact)

    get_audit_service().record(
        actor=principal.id,
        action="knowledge.artifact.upload",
        resource_type="knowledge_artifact",
        resource_id=artifact.id,
        project_id=project_id,
        detail={"filename": filename, "type": atype.value, "bytes": len(data)},
    )

    if auto_ingest:
        background.add_task(ingest_artifact, artifact, data)

    return artifact


# ------------------------------------------------------------------ ingest ----
@router.post("/knowledge/artifacts/{artifact_id}/ingest", response_model=IngestResult)
def ingest(artifact_id: str, principal: Principal = Depends(get_principal)) -> IngestResult:
    artifact = _require_artifact(artifact_id)
    result = ingest_artifact(artifact, data=None)
    get_audit_service().record(
        actor=principal.id,
        action="knowledge.artifact.ingest",
        resource_type="knowledge_artifact",
        resource_id=artifact_id,
        project_id=artifact.projectId,
        outcome="allowed" if result.error is None else "error",
        detail={"chunks": result.chunkCount, "error": result.error},
    )
    return result


# -------------------------------------------------------------------- list ----
@router.get("/knowledge/artifacts", response_model=list[KnowledgeArtifact])
def list_artifacts(project_id: str) -> list[KnowledgeArtifact]:
    _require_project(project_id)
    return get_knowledge_store().list_artifacts(project_id)


@router.get("/knowledge/artifacts/{artifact_id}", response_model=KnowledgeArtifact)
def get_artifact(artifact_id: str) -> KnowledgeArtifact:
    return _require_artifact(artifact_id)


@router.get("/knowledge/artifacts/{artifact_id}/chunks", response_model=list[KnowledgeChunk])
def get_chunks(artifact_id: str) -> list[KnowledgeChunk]:
    _require_artifact(artifact_id)
    return get_knowledge_store().get_chunks(artifact_id)


@router.delete("/knowledge/artifacts/{artifact_id}")
def remove_artifact(artifact_id: str, principal: Principal = Depends(get_principal)) -> dict:
    artifact = _require_artifact(artifact_id)
    ok = delete_artifact(artifact_id)
    get_audit_service().record(
        actor=principal.id,
        action="knowledge.artifact.delete",
        resource_type="knowledge_artifact",
        resource_id=artifact_id,
        project_id=artifact.projectId,
    )
    return {"deleted": ok, "artifactId": artifact_id}


# ------------------------------------------------------------------ search ----
@router.post("/knowledge/search", response_model=SearchResponse)
def search(req: SearchRequest, principal: Principal = Depends(get_principal)) -> SearchResponse:
    _require_project(req.projectId)
    result = search_knowledge(req)
    get_audit_service().record(
        actor=principal.id,
        action="knowledge.search",
        resource_type="knowledge_index",
        project_id=req.projectId,
        detail={"mode": req.mode, "results": len(result.results)},
    )
    return result


@router.post("/knowledge/rag/query", response_model=RagAnswer)
def rag_query(query: RagQuery, principal: Principal = Depends(get_principal)) -> RagAnswer:
    _require_project(query.projectId)
    answer = run_rag(query)
    # Audit every RAG query (mandatory).
    get_audit_service().record(
        actor=principal.id,
        action="knowledge.rag.query",
        resource_type="knowledge_index",
        project_id=query.projectId,
        detail={
            "scope": query.scope.value,
            "style": query.answerStyle.value,
            "citations": len(answer.citations),
            "confidence": answer.confidence,
        },
    )
    return answer


# ----------------------------------------------------------------- reindex ----
@router.post("/knowledge/reindex", response_model=list[IngestResult])
def reindex(project_id: str, principal: Principal = Depends(get_principal)) -> list[IngestResult]:
    _require_project(project_id)
    results = reindex_project(project_id)
    get_audit_service().record(
        actor=principal.id,
        action="knowledge.reindex",
        resource_type="knowledge_index",
        project_id=project_id,
        detail={"artifacts": len(results)},
    )
    return results


@router.get("/knowledge/index/status", response_model=IndexStatusModel)
def index_status(project_id: str) -> IndexStatusModel:
    _require_project(project_id)
    settings = get_settings()
    store = get_knowledge_store()
    index = get_knowledge_index()
    artifacts = store.list_artifacts(project_id)
    indexed = [a for a in artifacts if a.indexStatus.value == "indexed"]
    failed = [a for a in artifacts if a.indexStatus.value == "failed"]
    pending = [a for a in artifacts if a.indexStatus.value in ("not_indexed", "indexing")]
    return IndexStatusModel(
        projectId=project_id,
        indexName=index.index_name(project_id),
        searchConfigured=index.configured,
        embeddingConfigured=settings.openai_configured and bool(settings.azure_openai_embedding_deployment),
        documentIntelligenceConfigured=settings.document_intelligence_configured,
        artifactCount=len(artifacts),
        indexedArtifactCount=len(indexed),
        chunkCount=sum(a.chunkCount for a in artifacts),
        pendingArtifacts=len(pending),
        failedArtifacts=len(failed),
    )
