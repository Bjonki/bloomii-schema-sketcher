"""Datasheet + Component Intelligence Pipeline routes.

Project-scoped, audited, hardware-only. Uploads are sanitized, size- and
content-type-limited. Extraction is always cited and marked unverified; only
user/expert-verified fields can be applied. Nothing is auto-applied.
"""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, UploadFile

from ..auth import Principal, get_principal
from ..config import get_settings
from ..datasheets import (
    ApplyRequest,
    ApplyResponse,
    ComponentRole,
    DatasheetDocument,
    DocumentType,
    ExtractedComponentSpec,
    ExtractionStatus,
    ParseResult,
    ParseStatus,
    VerificationStatus,
    VerifyRequest,
    build_apply_proposals,
    extract_spec,
    get_datasheet_store,
    guess_doc_type,
    guess_role,
    parse_datasheet,
    store_raw_datasheet,
)
from ..knowledge import is_allowed_content_type, sanitize_filename
from ..services import get_audit_service, get_project_service

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _require_doc(doc_id: str) -> DatasheetDocument:
    doc = get_datasheet_store().get_doc(doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Datasheet not found.")
    return doc


def _index_in_knowledge_lake(project_id: str, filename: str, content_type: str, data: bytes, revision: str) -> str:
    """Best-effort: also index the datasheet in the Knowledge Lake for retrieval."""
    try:
        from ..knowledge import (
            KnowledgeArtifact,
            KnowledgeArtifactType,
            content_hash,
            get_knowledge_store,
            ingest_artifact,
            store_raw_artifact,
        )

        store = get_knowledge_store()
        digest = content_hash(data)
        existing = store.find_by_hash(project_id, digest)
        if existing is not None:
            return existing.id
        artifact = KnowledgeArtifact(
            projectId=project_id,
            artifactType=KnowledgeArtifactType.DATASHEET,
            filename=filename,
            contentType=content_type,
            hash=digest,
            revisionId=revision,
            tags=["datasheet"],
        )
        artifact.blobPath = store_raw_artifact(project_id, artifact, data)
        store.add_artifact(artifact)
        ingest_artifact(artifact, data)
        return artifact.id
    except Exception:
        return ""


def _do_parse(doc: DatasheetDocument, data: bytes) -> ParseResult:
    store = get_datasheet_store()
    doc.parseStatus = ParseStatus.PARSING
    store.add_doc(doc)
    try:
        pages = parse_datasheet(doc, data)
        store.set_pages(doc.id, pages)
        doc.pageCount = len(pages)
        doc.parseStatus = ParseStatus.PARSED
        # Improve role/doc-type guesses if not user-assigned.
        joined = "\n".join(str(p.get("text", "")) for p in pages[:4])
        if doc.componentRole == ComponentRole.UNKNOWN:
            doc.componentRole = guess_role(doc.filename, joined)
        if doc.documentType == DocumentType.UNKNOWN:
            doc.documentType = guess_doc_type(doc.filename, joined)
        store.add_doc(doc)
        tables = sum(len(p.get("tables", [])) for p in pages)
        return ParseResult(datasheetId=doc.id, parseStatus=ParseStatus.PARSED, pageCount=len(pages), tablesExtracted=tables)
    except Exception as exc:  # noqa: BLE001
        doc.parseStatus = ParseStatus.FAILED
        store.add_doc(doc)
        return ParseResult(datasheetId=doc.id, parseStatus=ParseStatus.FAILED, pageCount=0, tablesExtracted=0, error=str(exc))


def _do_extract(doc: DatasheetDocument) -> ExtractedComponentSpec:
    store = get_datasheet_store()
    doc.extractionStatus = ExtractionStatus.EXTRACTING
    store.add_doc(doc)
    pages = store.get_pages(doc.id)
    spec = extract_spec(doc, pages, doc.componentRole)
    store.set_specs(doc.id, [spec])
    doc.extractionStatus = ExtractionStatus.EXTRACTED
    doc.confidence = spec.confidence
    store.add_doc(doc)
    return spec


# ------------------------------------------------------------------ upload ----
@router.post("/datasheets/upload", response_model=DatasheetDocument)
async def upload(
    background: BackgroundTasks,
    file: UploadFile,
    project_id: str = Form(...),
    component_role: str = Form(default=ComponentRole.UNKNOWN.value),
    candidate_component_id: str = Form(default=""),
    manufacturer: str = Form(default=""),
    part_number: str = Form(default=""),
    revision_id: str = Form(default=""),
    auto_process: bool = Form(default=True),
    principal: Principal = Depends(get_principal),
) -> DatasheetDocument:
    _require_project(project_id)
    settings = get_settings()

    content_type = (file.content_type or "application/pdf").split(";")[0].strip().lower()
    if not is_allowed_content_type(content_type):
        raise HTTPException(status_code=415, detail=f"Unsupported content type: {content_type}")

    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_mb} MB limit.")
    # TODO(security): virus-scan hook before persisting.

    try:
        role = ComponentRole(component_role)
    except ValueError:
        role = ComponentRole.UNKNOWN

    import hashlib

    digest = hashlib.sha256(data).hexdigest()[:32]
    store = get_datasheet_store()
    existing = store.find_by_hash(project_id, digest)
    if existing is not None:
        return existing

    doc = DatasheetDocument(
        projectId=project_id,
        filename=sanitize_filename(file.filename or "datasheet.pdf"),
        contentType=content_type,
        componentRole=role,
        candidateComponentId=candidate_component_id,
        manufacturer=manufacturer,
        partNumber=part_number,
        hash=digest,
    )
    doc.artifactId = _index_in_knowledge_lake(project_id, doc.filename, content_type, data, revision_id)
    store_raw_datasheet(doc, data)
    store.add_doc(doc)

    get_audit_service().record(
        actor=principal.id,
        action="datasheet.upload",
        resource_type="datasheet",
        resource_id=doc.id,
        project_id=project_id,
        detail={"filename": doc.filename, "role": role.value, "bytes": len(data)},
    )

    if auto_process:
        def _pipeline() -> None:
            _do_parse(doc, data)
            _do_extract(doc)

        background.add_task(_pipeline)

    return doc


@router.post("/datasheets/{doc_id}/parse", response_model=ParseResult)
def parse(doc_id: str, principal: Principal = Depends(get_principal)) -> ParseResult:
    doc = _require_doc(doc_id)
    from ..azure import get_blob_store
    from ..datasheets import blob_container_for

    data = get_blob_store().download(blob_container_for(doc.projectId), f"{doc.hash}-{doc.filename}")
    result = _do_parse(doc, data)
    get_audit_service().record(actor=principal.id, action="datasheet.parse", resource_type="datasheet", resource_id=doc_id, project_id=doc.projectId, detail={"pages": result.pageCount})
    return result


@router.post("/datasheets/{doc_id}/extract", response_model=ExtractedComponentSpec)
def extract(doc_id: str, principal: Principal = Depends(get_principal)) -> ExtractedComponentSpec:
    doc = _require_doc(doc_id)
    if doc.parseStatus != ParseStatus.PARSED:
        from ..azure import get_blob_store
        from ..datasheets import blob_container_for

        data = get_blob_store().download(blob_container_for(doc.projectId), f"{doc.hash}-{doc.filename}")
        _do_parse(doc, data)
    spec = _do_extract(doc)
    get_audit_service().record(
        actor=principal.id,
        action="datasheet.extract",
        resource_type="datasheet",
        resource_id=doc_id,
        project_id=doc.projectId,
        detail={"fields": len(spec.extractedFields), "confidence": spec.confidence, "usedLiveModel": spec.usedLiveModel},
    )
    return spec


@router.get("/datasheets", response_model=list[DatasheetDocument])
def list_datasheets(project_id: str) -> list[DatasheetDocument]:
    _require_project(project_id)
    return get_datasheet_store().list_docs(project_id)


@router.get("/datasheets/{doc_id}/extractions", response_model=list[ExtractedComponentSpec])
def extractions(doc_id: str) -> list[ExtractedComponentSpec]:
    _require_doc(doc_id)
    return get_datasheet_store().get_specs(doc_id)


@router.post("/datasheets/{doc_id}/verify", response_model=ExtractedComponentSpec)
def verify(doc_id: str, req: VerifyRequest, principal: Principal = Depends(get_principal)) -> ExtractedComponentSpec:
    _require_doc(doc_id)
    store = get_datasheet_store()
    spec = store.find_spec(req.specId)
    if spec is None or spec.datasheetId != doc_id:
        raise HTTPException(status_code=404, detail="Spec not found for this datasheet.")
    status_by_id = {v.fieldId: v.verificationStatus for v in req.verifications}
    for f in spec.extractedFields:
        if f.id in status_by_id:
            f.verificationStatus = status_by_id[f.id]
    verified = sum(1 for f in spec.extractedFields if f.verificationStatus in (VerificationStatus.USER_VERIFIED, VerificationStatus.EXPERT_VERIFIED))
    doc = store.get_doc(doc_id)
    if doc:
        doc.verifiedFieldCount = verified
        store.add_doc(doc)
    store.set_specs(doc_id, store.get_specs(doc_id))
    get_audit_service().record(actor=principal.id, action="datasheet.verify", resource_type="datasheet_spec", resource_id=req.specId, project_id=spec.projectId, detail={"verified": verified})
    return spec


@router.post("/datasheets/{doc_id}/apply", response_model=ApplyResponse)
def apply(doc_id: str, req: ApplyRequest, principal: Principal = Depends(get_principal)) -> ApplyResponse:
    doc = _require_doc(doc_id)
    store = get_datasheet_store()
    spec = store.find_spec(req.specId)
    if spec is None or spec.datasheetId != doc_id:
        raise HTTPException(status_code=404, detail="Spec not found for this datasheet.")
    proposals, skipped = build_apply_proposals(spec, req.targetModule, req.fieldIds, req.candidateComponentId or doc.candidateComponentId)
    get_audit_service().record(
        actor=principal.id,
        action="datasheet.apply",
        resource_type="datasheet_spec",
        resource_id=req.specId,
        project_id=spec.projectId,
        detail={"targetModule": req.targetModule.value, "proposals": len(proposals), "skippedUnverified": len(skipped)},
    )
    return ApplyResponse(proposals=proposals, skippedUnverified=skipped)
