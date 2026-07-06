"""Project, artifact and job models (Pydantic v2)."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .common import (
    ArtifactType,
    IndexedStatus,
    JobStatus,
    JobType,
    ParsedStatus,
    SyncStatus,
    now_iso,
)


class CloudProject(BaseModel):
    id: str
    localProjectId: str
    name: str
    revision: str
    ownerId: str
    createdAt: str
    updatedAt: str
    syncStatus: SyncStatus = SyncStatus.UNKNOWN
    lastSyncedAt: str | None = None
    storageContainer: str
    searchIndexName: str
    metadata: dict = Field(default_factory=dict)


class ProjectSyncRequest(BaseModel):
    localProjectId: str
    name: str
    revision: str
    ownerId: str
    schemaVersion: int = 1
    localUpdatedAt: str = Field(default_factory=now_iso)
    metadata: dict = Field(default_factory=dict)


class CloudArtifact(BaseModel):
    id: str
    projectId: str
    artifactType: ArtifactType
    filename: str
    contentType: str
    blobUrl: str
    hash: str
    sourceRevision: str
    parsedStatus: ParsedStatus = ParsedStatus.NOT_PARSED
    indexedStatus: IndexedStatus = IndexedStatus.NOT_INDEXED
    metadata: dict = Field(default_factory=dict)
    createdAt: str = Field(default_factory=now_iso)


class IngestRequest(BaseModel):
    artifactIds: list[str] = Field(default_factory=list)


class CloudJob(BaseModel):
    id: str
    projectId: str
    jobType: JobType
    status: JobStatus = JobStatus.QUEUED
    progress: float = 0.0
    input: dict = Field(default_factory=dict)
    output: dict | None = None
    error: str | None = None
    createdAt: str = Field(default_factory=now_iso)
    updatedAt: str = Field(default_factory=now_iso)
