"""In-memory repository (local-first default).

Thread-safe stores for projects, artifacts and jobs. When PostgreSQL is
configured the same interface would be backed by the database; the in-memory
implementation keeps the backend fully functional offline and in tests.
"""

from __future__ import annotations

import threading

from ..models import CloudArtifact, CloudJob, CloudProject


class Repository:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._projects: dict[str, CloudProject] = {}
        self._artifacts: dict[str, CloudArtifact] = {}
        self._jobs: dict[str, CloudJob] = {}
        # index: localProjectId -> cloud project id
        self._by_local: dict[str, str] = {}

    # --- projects ----------------------------------------------------------
    def upsert_project(self, project: CloudProject) -> CloudProject:
        with self._lock:
            self._projects[project.id] = project
            self._by_local[project.localProjectId] = project.id
            return project

    def get_project(self, project_id: str) -> CloudProject | None:
        with self._lock:
            return self._projects.get(project_id)

    def find_by_local(self, local_project_id: str) -> CloudProject | None:
        with self._lock:
            cid = self._by_local.get(local_project_id)
            return self._projects.get(cid) if cid else None

    def list_projects(self, owner_id: str | None = None) -> list[CloudProject]:
        with self._lock:
            items = list(self._projects.values())
        if owner_id:
            items = [p for p in items if p.ownerId == owner_id]
        return items

    # --- artifacts ---------------------------------------------------------
    def add_artifact(self, artifact: CloudArtifact) -> CloudArtifact:
        with self._lock:
            self._artifacts[artifact.id] = artifact
            return artifact

    def get_artifact(self, artifact_id: str) -> CloudArtifact | None:
        with self._lock:
            return self._artifacts.get(artifact_id)

    def list_artifacts(self, project_id: str) -> list[CloudArtifact]:
        with self._lock:
            return [a for a in self._artifacts.values() if a.projectId == project_id]

    def find_artifact_by_hash(self, project_id: str, hash_: str) -> CloudArtifact | None:
        with self._lock:
            for a in self._artifacts.values():
                if a.projectId == project_id and a.hash == hash_:
                    return a
            return None

    # --- jobs --------------------------------------------------------------
    def add_job(self, job: CloudJob) -> CloudJob:
        with self._lock:
            self._jobs[job.id] = job
            return job

    def get_job(self, job_id: str) -> CloudJob | None:
        with self._lock:
            return self._jobs.get(job_id)

    def update_job(self, job: CloudJob) -> CloudJob:
        with self._lock:
            self._jobs[job.id] = job
            return job

    def list_jobs(self, project_id: str) -> list[CloudJob]:
        with self._lock:
            return [j for j in self._jobs.values() if j.projectId == project_id]


_repo: Repository | None = None


def get_repository() -> Repository:
    global _repo
    if _repo is None:
        _repo = Repository()
    return _repo
