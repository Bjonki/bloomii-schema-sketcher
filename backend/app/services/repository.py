"""Repository layer.

Two interchangeable implementations behind `get_repository()`:

* `Repository` — thread-safe in-memory store (local-first default, tests).
* `PostgresRepository` — durable PostgreSQL-backed store used when
  `DATABASE_URL` is configured (data survives restarts).

Both expose the same interface. When PostgreSQL is configured but unreachable
(driver missing / connection fails) the in-memory store is used so the backend
still runs.
"""

from __future__ import annotations

import threading
from typing import Any

from ..config import get_settings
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


class PostgresRepository:
    """Durable PostgreSQL-backed repository.

    Each entity is stored as a JSONB document keyed by ``id`` with a few
    indexed columns for lookups. The Pydantic model stays the single source of
    truth (no ORM / migration drift). Interface mirrors ``Repository``.
    """

    _SCHEMA = """
    CREATE TABLE IF NOT EXISTS projects (
        id text PRIMARY KEY,
        local_project_id text,
        owner_id text,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_projects_local ON projects (local_project_id);
    CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects (owner_id);
    CREATE TABLE IF NOT EXISTS artifacts (
        id text PRIMARY KEY,
        project_id text,
        hash text,
        data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_artifacts_project ON artifacts (project_id);
    CREATE INDEX IF NOT EXISTS idx_artifacts_hash ON artifacts (project_id, hash);
    CREATE TABLE IF NOT EXISTS jobs (
        id text PRIMARY KEY,
        project_id text,
        data jsonb NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_project ON jobs (project_id);
    """

    def __init__(self, pool: Any) -> None:
        from psycopg.types.json import Json  # type: ignore

        self._pool = pool
        self._Json = Json
        # psycopg3 uses the extended protocol (one statement per execute), so
        # run each DDL statement individually.
        with self._pool.connection() as conn:
            for statement in self._SCHEMA.split(";"):
                stmt = statement.strip()
                if stmt:
                    conn.execute(stmt)

    def _json(self, model: Any) -> Any:
        return self._Json(model.model_dump(mode="json"))

    # --- projects ----------------------------------------------------------
    def upsert_project(self, project: CloudProject) -> CloudProject:
        with self._pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO projects (id, local_project_id, owner_id, data, updated_at)
                VALUES (%s, %s, %s, %s, now())
                ON CONFLICT (id) DO UPDATE SET
                    local_project_id = EXCLUDED.local_project_id,
                    owner_id = EXCLUDED.owner_id,
                    data = EXCLUDED.data,
                    updated_at = now()
                """,
                (project.id, project.localProjectId, project.ownerId, self._json(project)),
            )
        return project

    def get_project(self, project_id: str) -> CloudProject | None:
        with self._pool.connection() as conn:
            row = conn.execute("SELECT data FROM projects WHERE id = %s", (project_id,)).fetchone()
        return CloudProject.model_validate(row[0]) if row else None

    def find_by_local(self, local_project_id: str) -> CloudProject | None:
        with self._pool.connection() as conn:
            row = conn.execute(
                "SELECT data FROM projects WHERE local_project_id = %s ORDER BY updated_at DESC LIMIT 1",
                (local_project_id,),
            ).fetchone()
        return CloudProject.model_validate(row[0]) if row else None

    def list_projects(self, owner_id: str | None = None) -> list[CloudProject]:
        with self._pool.connection() as conn:
            if owner_id:
                rows = conn.execute("SELECT data FROM projects WHERE owner_id = %s", (owner_id,)).fetchall()
            else:
                rows = conn.execute("SELECT data FROM projects").fetchall()
        return [CloudProject.model_validate(r[0]) for r in rows]

    # --- artifacts ---------------------------------------------------------
    def add_artifact(self, artifact: CloudArtifact) -> CloudArtifact:
        with self._pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO artifacts (id, project_id, hash, data)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                    project_id = EXCLUDED.project_id,
                    hash = EXCLUDED.hash,
                    data = EXCLUDED.data
                """,
                (artifact.id, artifact.projectId, artifact.hash, self._json(artifact)),
            )
        return artifact

    def get_artifact(self, artifact_id: str) -> CloudArtifact | None:
        with self._pool.connection() as conn:
            row = conn.execute("SELECT data FROM artifacts WHERE id = %s", (artifact_id,)).fetchone()
        return CloudArtifact.model_validate(row[0]) if row else None

    def list_artifacts(self, project_id: str) -> list[CloudArtifact]:
        with self._pool.connection() as conn:
            rows = conn.execute("SELECT data FROM artifacts WHERE project_id = %s", (project_id,)).fetchall()
        return [CloudArtifact.model_validate(r[0]) for r in rows]

    def find_artifact_by_hash(self, project_id: str, hash_: str) -> CloudArtifact | None:
        with self._pool.connection() as conn:
            row = conn.execute(
                "SELECT data FROM artifacts WHERE project_id = %s AND hash = %s LIMIT 1",
                (project_id, hash_),
            ).fetchone()
        return CloudArtifact.model_validate(row[0]) if row else None

    # --- jobs --------------------------------------------------------------
    def add_job(self, job: CloudJob) -> CloudJob:
        with self._pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO jobs (id, project_id, data)
                VALUES (%s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                    project_id = EXCLUDED.project_id,
                    data = EXCLUDED.data
                """,
                (job.id, job.projectId, self._json(job)),
            )
        return job

    def get_job(self, job_id: str) -> CloudJob | None:
        with self._pool.connection() as conn:
            row = conn.execute("SELECT data FROM jobs WHERE id = %s", (job_id,)).fetchone()
        return CloudJob.model_validate(row[0]) if row else None

    def update_job(self, job: CloudJob) -> CloudJob:
        return self.add_job(job)

    def list_jobs(self, project_id: str) -> list[CloudJob]:
        with self._pool.connection() as conn:
            rows = conn.execute("SELECT data FROM jobs WHERE project_id = %s", (project_id,)).fetchall()
        return [CloudJob.model_validate(r[0]) for r in rows]


_repo: Repository | PostgresRepository | None = None


def get_repository() -> Repository | PostgresRepository:
    """Return the durable Postgres repository when configured, else in-memory.

    Falls back to the in-memory store when the database is not configured or
    the connection pool cannot be created (driver missing / unreachable).
    """
    global _repo
    if _repo is not None:
        return _repo

    settings = get_settings()
    if settings.database_configured:
        try:
            from ..azure.database import get_database

            pool = get_database().pool()
            if pool is not None:
                _repo = PostgresRepository(pool)
                return _repo
        except Exception:
            # Fall through to the in-memory store so the backend stays up.
            pass

    _repo = Repository()
    return _repo
