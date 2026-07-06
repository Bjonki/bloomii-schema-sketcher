"""Artifact service — upload to Blob, dedupe by content hash."""

from __future__ import annotations

import hashlib

from ..azure import get_blob_store
from ..config import get_settings
from ..models import ArtifactType, CloudArtifact, gen_id
from .repository import get_repository


class ArtifactTooLargeError(Exception):
    pass


class ArtifactService:
    def __init__(self) -> None:
        self.repo = get_repository()
        self.blob = get_blob_store()
        self.settings = get_settings()

    def upload(
        self,
        *,
        project_id: str,
        container: str,
        filename: str,
        content_type: str,
        data: bytes,
        artifact_type: ArtifactType,
        source_revision: str,
    ) -> CloudArtifact:
        # Cost / abuse control: enforce max upload size.
        max_bytes = self.settings.max_upload_mb * 1024 * 1024
        if len(data) > max_bytes:
            raise ArtifactTooLargeError(
                f"File {filename} is {len(data) // 1024} KB, exceeds {self.settings.max_upload_mb} MB limit."
            )

        digest = hashlib.sha256(data).hexdigest()[:32]

        # Idempotent: if we already have this exact content for the project,
        # return the existing artifact instead of re-uploading.
        existing = self.repo.find_artifact_by_hash(project_id, digest)
        if existing is not None:
            return existing

        blob_name = f"{source_revision}/{digest}-{filename}"
        blob_url = self.blob.upload(container, blob_name, data, content_type)

        artifact = CloudArtifact(
            id=gen_id("art"),
            projectId=project_id,
            artifactType=artifact_type,
            filename=filename,
            contentType=content_type,
            blobUrl=blob_url,
            hash=digest,
            sourceRevision=source_revision,
        )
        return self.repo.add_artifact(artifact)

    def list_for_project(self, project_id: str) -> list[CloudArtifact]:
        return self.repo.list_artifacts(project_id)


_service: ArtifactService | None = None


def get_artifact_service() -> ArtifactService:
    global _service
    if _service is None:
        _service = ArtifactService()
    return _service
