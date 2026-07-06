"""Ingestion pipeline: parse -> chunk -> index.

Runs for a set of artifacts within a job. Idempotent: re-running re-indexes the
same chunk ids (upsert). Enforces the per-job file cap for cost control.
"""

from __future__ import annotations

from ..azure import get_blob_store, get_search_index
from ..config import get_settings
from ..models import CloudJob, CloudProject, IndexedStatus, ParsedStatus
from ..services import get_job_service, get_repository
from .parsers import build_index_documents, chunk_text, parse_artifact_text


def run_ingestion(job: CloudJob, project: CloudProject, artifact_ids: list[str]) -> dict:
    """Ingest artifacts for a project. Returns a summary dict for the job output."""
    settings = get_settings()
    repo = get_repository()
    jobs = get_job_service()
    blob = get_blob_store()
    search = get_search_index()

    # Cost control: cap the number of files per job.
    capped_ids = artifact_ids[: settings.max_ingestion_files_per_job]

    artifacts = [a for aid in capped_ids if (a := repo.get_artifact(aid)) is not None]
    if not artifacts:
        artifacts = repo.list_artifacts(project.id)[: settings.max_ingestion_files_per_job]

    total = max(1, len(artifacts))
    indexed_chunks = 0
    parsed = 0
    failures: list[str] = []

    container = project.storageContainer
    for i, artifact in enumerate(artifacts):
        try:
            artifact.parsedStatus = ParsedStatus.PARSING
            repo.add_artifact(artifact)

            blob_name = f"{artifact.sourceRevision}/{artifact.hash}-{artifact.filename}"
            data = blob.download(container, blob_name)
            text = parse_artifact_text(artifact, data)
            chunks = chunk_text(text)
            docs = build_index_documents(artifact, chunks)
            if docs:
                indexed_chunks += search.upsert_chunks(project.searchIndexName, docs)

            artifact.parsedStatus = ParsedStatus.PARSED
            artifact.indexedStatus = IndexedStatus.INDEXED
            repo.add_artifact(artifact)
            parsed += 1
        except Exception as exc:  # noqa: BLE001
            artifact.parsedStatus = ParsedStatus.FAILED
            artifact.indexedStatus = IndexedStatus.FAILED
            repo.add_artifact(artifact)
            failures.append(f"{artifact.filename}: {exc}")

        jobs.set_progress(job, 100.0 * (i + 1) / total)

    return {
        "artifactsProcessed": parsed,
        "chunksIndexed": indexed_chunks,
        "failures": failures,
        "skipped": max(0, len(artifact_ids) - len(capped_ids)),
    }
