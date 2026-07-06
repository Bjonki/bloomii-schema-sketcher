"""Expert Feedback + Document Intelligence Pipeline routes.

Project-scoped, audited, hardware-only. Uploads/pastes are sanitized, size- and
content-type-limited. Classification is deterministic + cited; nothing is
applied without user approval.
"""

from __future__ import annotations

import hashlib

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, UploadFile

from ..auth import Principal, get_principal
from ..config import get_settings
from ..feedback_doc import (
    ApplyRequest,
    ApplyResponse,
    ClassificationStatus,
    ClassifyRequest,
    DocumentType,
    FeedbackClassificationOutput,
    FeedbackDocument,
    ParsedFeedbackSegment,
    ParseStatus,
    PasteRequest,
    ReviewerRole,
    build_apply_proposals,
    build_output,
    classify_segments,
    get_feedback_doc_store,
    guess_doc_type,
    link_segments,
    parse_document,
    segment_document,
    store_raw,
)
from ..knowledge import is_allowed_content_type, sanitize_filename
from ..services import get_audit_service, get_project_service

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _require_doc(doc_id: str) -> FeedbackDocument:
    doc = get_feedback_doc_store().get_doc(doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Feedback document not found.")
    return doc


def _index_in_knowledge_lake(project_id: str, filename: str, content_type: str, data: bytes, revision: str) -> str:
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
            artifactType=KnowledgeArtifactType.EXPERT_FEEDBACK,
            filename=filename,
            contentType=content_type,
            hash=digest,
            revisionId=revision,
            tags=["expert_feedback"],
        )
        artifact.blobPath = store_raw_artifact(project_id, artifact, data)
        store.add_artifact(artifact)
        ingest_artifact(artifact, data)
        return artifact.id
    except Exception:
        return ""


def _do_parse(doc: FeedbackDocument, data: bytes) -> list[ParsedFeedbackSegment]:
    store = get_feedback_doc_store()
    doc.parseStatus = ParseStatus.PARSING
    store.add_doc(doc)
    try:
        pages = parse_document(doc, data)
        doc.pageCount = len(pages)
        joined = "\n".join(str(p.get("text", "")) for p in pages[:4])
        if doc.documentType == DocumentType.OTHER:
            doc.documentType = guess_doc_type(doc.filename, joined)
        segments = segment_document(doc, pages)
        store.set_segments(doc.id, segments)
        doc.segmentCount = len(segments)
        doc.parseStatus = ParseStatus.PARSED
        store.add_doc(doc)
        return segments
    except Exception:
        doc.parseStatus = ParseStatus.FAILED
        store.add_doc(doc)
        return []


# ------------------------------------------------------------------ upload ----
@router.post("/feedback-docs/upload", response_model=FeedbackDocument)
async def upload(
    background: BackgroundTasks,
    file: UploadFile,
    project_id: str = Form(...),
    revision_id: str = Form(default=""),
    document_type: str = Form(default=DocumentType.OTHER.value),
    reviewer_name: str = Form(default=""),
    reviewer_role: str = Form(default=ReviewerRole.UNKNOWN.value),
    reviewed_artifacts: str = Form(default=""),
    principal: Principal = Depends(get_principal),
) -> FeedbackDocument:
    _require_project(project_id)
    settings = get_settings()

    content_type = (file.content_type or "text/plain").split(";")[0].strip().lower()
    if not is_allowed_content_type(content_type):
        raise HTTPException(status_code=415, detail=f"Unsupported content type: {content_type}")
    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_mb} MB limit.")

    try:
        dtype = DocumentType(document_type)
    except ValueError:
        dtype = DocumentType.OTHER
    try:
        role = ReviewerRole(reviewer_role)
    except ValueError:
        role = ReviewerRole.UNKNOWN

    digest = hashlib.sha256(data).hexdigest()[:32]
    store = get_feedback_doc_store()
    existing = store.find_by_hash(project_id, digest)
    if existing is not None:
        return existing

    doc = FeedbackDocument(
        projectId=project_id,
        revisionId=revision_id,
        filename=sanitize_filename(file.filename or "feedback.txt"),
        contentType=content_type,
        documentType=dtype,
        reviewerName=reviewer_name,
        reviewerRole=role,
        reviewedArtifacts=[a.strip() for a in reviewed_artifacts.split(",") if a.strip()],
        hash=digest,
    )
    doc.artifactId = _index_in_knowledge_lake(project_id, doc.filename, content_type, data, revision_id)
    doc.blobPath = store_raw(doc, data)
    store.add_doc(doc)

    get_audit_service().record(actor=principal.id, action="feedback_doc.upload", resource_type="feedback_doc", resource_id=doc.id, project_id=project_id, detail={"filename": doc.filename, "type": dtype.value})
    background.add_task(_do_parse, doc, data)
    return doc


@router.post("/feedback-docs/paste", response_model=FeedbackDocument)
def paste(req: PasteRequest, principal: Principal = Depends(get_principal)) -> FeedbackDocument:
    _require_project(req.projectId)
    data = req.text.encode("utf-8")
    digest = hashlib.sha256(data).hexdigest()[:32]
    store = get_feedback_doc_store()
    existing = store.find_by_hash(req.projectId, digest)
    if existing is not None:
        return existing

    doc = FeedbackDocument(
        projectId=req.projectId,
        revisionId=req.revisionId,
        filename=sanitize_filename(req.filename),
        contentType="text/plain",
        documentType=req.documentType,
        reviewerName=req.reviewerName,
        reviewerRole=req.reviewerRole,
        reviewedArtifacts=req.reviewedArtifacts,
        hash=digest,
    )
    doc.artifactId = _index_in_knowledge_lake(req.projectId, doc.filename, "text/plain", data, req.revisionId)
    doc.blobPath = store_raw(doc, data)
    store.add_doc(doc)
    _do_parse(doc, data)  # inline — pasted text is small
    get_audit_service().record(actor=principal.id, action="feedback_doc.paste", resource_type="feedback_doc", resource_id=doc.id, project_id=req.projectId, detail={"segments": doc.segmentCount})
    return doc


@router.post("/feedback-docs/{doc_id}/parse", response_model=list[ParsedFeedbackSegment])
def parse(doc_id: str, principal: Principal = Depends(get_principal)) -> list[ParsedFeedbackSegment]:
    doc = _require_doc(doc_id)
    from ..azure import get_blob_store
    from ..feedback_doc import blob_container_for

    data = get_blob_store().download(blob_container_for(doc.projectId), f"{doc.hash}-{doc.filename}")
    segments = _do_parse(doc, data)
    get_audit_service().record(actor=principal.id, action="feedback_doc.parse", resource_type="feedback_doc", resource_id=doc_id, project_id=doc.projectId, detail={"segments": len(segments)})
    return segments


@router.post("/feedback-docs/{doc_id}/classify", response_model=FeedbackClassificationOutput)
def classify(doc_id: str, req: ClassifyRequest, principal: Principal = Depends(get_principal)) -> FeedbackClassificationOutput:
    doc = _require_doc(doc_id)
    store = get_feedback_doc_store()
    doc.classificationStatus = ClassificationStatus.CLASSIFYING
    store.add_doc(doc)
    segments = store.get_segments(doc_id)
    if not segments:
        from ..azure import get_blob_store
        from ..feedback_doc import blob_container_for

        data = get_blob_store().download(blob_container_for(doc.projectId), f"{doc.hash}-{doc.filename}")
        segments = _do_parse(doc, data)

    segments, used_live = classify_segments(segments)
    segments = link_segments(segments, req.projectContext)
    store.set_segments(doc_id, segments)
    output = build_output(doc, segments, used_live)
    store.set_output(doc_id, output)
    doc.classificationStatus = ClassificationStatus.CLASSIFIED
    store.add_doc(doc)

    get_audit_service().record(
        actor=principal.id,
        action="feedback_doc.classify",
        resource_type="feedback_doc",
        resource_id=doc_id,
        project_id=doc.projectId,
        detail={"segments": len(segments), "critical": len(output.criticalIssues), "proposals": len(output.proposedActions), "usedLiveModel": used_live},
    )
    return output


@router.get("/feedback-docs", response_model=list[FeedbackDocument])
def list_docs(project_id: str) -> list[FeedbackDocument]:
    _require_project(project_id)
    return get_feedback_doc_store().list_docs(project_id)


@router.get("/feedback-docs/{doc_id}", response_model=FeedbackDocument)
def get_doc(doc_id: str) -> FeedbackDocument:
    return _require_doc(doc_id)


@router.get("/feedback-docs/{doc_id}/segments", response_model=list[ParsedFeedbackSegment])
def get_segments(doc_id: str) -> list[ParsedFeedbackSegment]:
    _require_doc(doc_id)
    return get_feedback_doc_store().get_segments(doc_id)


@router.post("/feedback-docs/{doc_id}/apply", response_model=ApplyResponse)
def apply(doc_id: str, req: ApplyRequest, principal: Principal = Depends(get_principal)) -> ApplyResponse:
    doc = _require_doc(doc_id)
    store = get_feedback_doc_store()
    segments = store.get_segments(doc_id)
    # Mark approved segments.
    approved_ids = set(req.segmentIds)
    for seg in segments:
        if seg.id in approved_ids:
            seg.approved = True
    store.set_segments(doc_id, segments)
    doc.approvedCount = sum(1 for s in segments if s.approved)
    store.add_doc(doc)

    proposals, combined = build_apply_proposals(doc, segments, req.segmentIds)
    if req.actionIds:
        proposals = [p for p in proposals if p.id in req.actionIds] or proposals

    get_audit_service().record(
        actor=principal.id,
        action="feedback_doc.apply",
        resource_type="feedback_doc",
        resource_id=doc_id,
        project_id=doc.projectId,
        detail={"approvedSegments": len(approved_ids), "proposals": len(proposals)},
    )
    return ApplyResponse(proposals=proposals, combinedFeedbackText=combined, approvedSegmentCount=len(approved_ids))
