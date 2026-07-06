"""Project, artifact and ingestion routes."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, UploadFile

from ..auth import Principal, get_principal
from ..models import (
    ArtifactType,
    CloudArtifact,
    CloudJob,
    CloudProject,
    IngestRequest,
    JobType,
    ProjectSyncRequest,
)
from ..services import (
    ArtifactTooLargeError,
    get_artifact_service,
    get_audit_service,
    get_job_service,
    get_project_service,
)

router = APIRouter()


def _require_project(project_id: str) -> CloudProject:
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


@router.post("/projects/sync", response_model=CloudProject)
def sync_project(
    req: ProjectSyncRequest, principal: Principal = Depends(get_principal)
) -> CloudProject:
    # Enforce the owner boundary against the authenticated principal when known.
    if principal.auth_mode == "entra_id" and req.ownerId not in (principal.id, principal.display_name):
        # Allow but scope to the caller's identity to prevent cross-tenant writes.
        req.ownerId = principal.id
    try:
        project = get_project_service().sync(req)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    get_audit_service().record(
        actor=principal.id,
        action="project.sync",
        resource_type="project",
        resource_id=project.id,
        project_id=project.id,
        detail={"syncStatus": project.syncStatus.value},
    )
    return project


@router.get("/projects/{project_id}", response_model=CloudProject)
def get_project(project_id: str) -> CloudProject:
    return _require_project(project_id)


@router.get("/projects/{project_id}/artifacts", response_model=list[CloudArtifact])
def list_artifacts(project_id: str) -> list[CloudArtifact]:
    _require_project(project_id)
    return get_artifact_service().list_for_project(project_id)


@router.post("/projects/{project_id}/artifacts", response_model=CloudArtifact)
async def upload_artifact(
    project_id: str,
    file: UploadFile,
    artifact_type: str = Form(default=ArtifactType.OTHER.value),
    source_revision: str = Form(default="0.1"),
    principal: Principal = Depends(get_principal),
) -> CloudArtifact:
    project = _require_project(project_id)
    data = await file.read()
    try:
        atype = ArtifactType(artifact_type)
    except ValueError:
        atype = ArtifactType.OTHER
    try:
        artifact = get_artifact_service().upload(
            project_id=project.id,
            container=project.storageContainer,
            filename=file.filename or "upload.bin",
            content_type=file.content_type or "application/octet-stream",
            data=data,
            artifact_type=atype,
            source_revision=source_revision,
        )
    except ArtifactTooLargeError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    get_audit_service().record(
        actor=principal.id,
        action="artifact.upload",
        resource_type="artifact",
        resource_id=artifact.id,
        project_id=project.id,
        detail={"filename": artifact.filename, "type": atype.value},
    )
    return artifact


@router.post("/projects/{project_id}/ingest", response_model=CloudJob)
def ingest_project(
    project_id: str,
    req: IngestRequest,
    background: BackgroundTasks,
    principal: Principal = Depends(get_principal),
) -> CloudJob:
    project = _require_project(project_id)
    jobs = get_job_service()
    job = jobs.create(project.id, JobType.ARTIFACT_INGESTION, {"artifactIds": req.artifactIds})

    # Hand off to a real queue if configured; otherwise run in the background.
    if not jobs.enqueue(job):
        from ..jobs import execute_job

        background.add_task(execute_job, job)

    get_audit_service().record(
        actor=principal.id,
        action="project.ingest",
        resource_type="job",
        resource_id=job.id,
        project_id=project.id,
        detail={"artifactCount": len(req.artifactIds)},
    )
    return job
