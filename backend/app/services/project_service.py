"""Project sync service.

Implements explicit, non-destructive sync with conflict detection (local_newer
/ cloud_newer / conflict). Provisions the per-project storage container and
search index name. Enforces the project/owner boundary.
"""

from __future__ import annotations

from ..azure import get_blob_store, get_search_index
from ..models import CloudProject, ProjectSyncRequest, SyncStatus, gen_id, now_iso
from .repository import get_repository


def _decide_status(local_updated: str, cloud: CloudProject) -> SyncStatus:
    """Mirror of the frontend decideSync, server-authoritative."""
    from datetime import datetime

    def ms(value: str | None) -> float:
        if not value:
            return 0.0
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
        except ValueError:
            return 0.0

    local = ms(local_updated)
    remote = ms(cloud.updatedAt)
    synced = ms(cloud.lastSyncedAt)
    local_changed = local > synced
    cloud_changed = remote > synced
    if not local_changed and not cloud_changed:
        return SyncStatus.SYNCED
    if local_changed and not cloud_changed:
        return SyncStatus.LOCAL_NEWER
    if cloud_changed and not local_changed:
        return SyncStatus.CLOUD_NEWER
    return SyncStatus.CONFLICT


class ProjectService:
    def __init__(self) -> None:
        self.repo = get_repository()

    def sync(self, req: ProjectSyncRequest) -> CloudProject:
        """Create or update the cloud project record. Non-destructive.

        On conflict (both sides changed) the project is stored with a CONFLICT
        status and callers must merge manually — nothing is overwritten blindly.
        """
        existing = self.repo.find_by_local(req.localProjectId)
        now = now_iso()

        if existing is None:
            cloud_id = gen_id("cp")
            # Blob container names must be lowercase and cannot contain
            # underscores (gen_id yields "cp_<hex>"), so sanitize like the index.
            container = f"proj-{cloud_id}".replace("_", "-").lower()
            index = get_search_index().index_name(cloud_id)
            get_blob_store().ensure_container(container)
            project = CloudProject(
                id=cloud_id,
                localProjectId=req.localProjectId,
                name=req.name,
                revision=req.revision,
                ownerId=req.ownerId,
                createdAt=now,
                updatedAt=req.localUpdatedAt,
                syncStatus=SyncStatus.SYNCED,
                lastSyncedAt=now,
                storageContainer=container,
                searchIndexName=index,
                metadata=req.metadata,
            )
            return self.repo.upsert_project(project)

        # Owner boundary check.
        if existing.ownerId != req.ownerId:
            raise PermissionError("Project owned by a different tenant/owner.")

        status = _decide_status(req.localUpdatedAt, existing)
        if status == SyncStatus.CONFLICT:
            existing.syncStatus = SyncStatus.CONFLICT
            return self.repo.upsert_project(existing)

        # Safe to accept the local snapshot.
        existing.name = req.name
        existing.revision = req.revision
        existing.updatedAt = req.localUpdatedAt
        existing.metadata = {**existing.metadata, **req.metadata}
        existing.syncStatus = SyncStatus.SYNCED
        existing.lastSyncedAt = now
        return self.repo.upsert_project(existing)

    def get(self, project_id: str) -> CloudProject | None:
        return self.repo.get_project(project_id)


_service: ProjectService | None = None


def get_project_service() -> ProjectService:
    global _service
    if _service is None:
        _service = ProjectService()
    return _service
