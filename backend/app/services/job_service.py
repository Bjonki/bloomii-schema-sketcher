"""Job lifecycle service.

Creates jobs, enqueues them (Service Bus / Storage Queue) or runs them
in-process (local-first), and exposes status. Jobs are idempotent where
possible (dedupe by content hash upstream; safe re-runs here).
"""

from __future__ import annotations

from ..azure import get_job_queue
from ..models import CloudJob, JobStatus, JobType, gen_id, now_iso
from .repository import get_repository


class JobService:
    def __init__(self) -> None:
        self.repo = get_repository()
        self.queue = get_job_queue()

    def create(self, project_id: str, job_type: JobType, input_: dict) -> CloudJob:
        job = CloudJob(
            id=gen_id("job"),
            projectId=project_id,
            jobType=job_type,
            status=JobStatus.QUEUED,
            input=input_,
        )
        self.repo.add_job(job)
        return job

    def enqueue(self, job: CloudJob) -> bool:
        """Hand off to a real queue. Returns False when running in-process."""
        return self.queue.enqueue(job.id, {"jobType": job.jobType.value, "projectId": job.projectId})

    def mark_running(self, job: CloudJob, progress: float = 5.0) -> CloudJob:
        job.status = JobStatus.RUNNING
        job.progress = progress
        job.updatedAt = now_iso()
        return self.repo.update_job(job)

    def set_progress(self, job: CloudJob, progress: float) -> CloudJob:
        job.progress = max(0.0, min(100.0, progress))
        job.updatedAt = now_iso()
        return self.repo.update_job(job)

    def complete(self, job: CloudJob, output: dict) -> CloudJob:
        job.status = JobStatus.SUCCEEDED
        job.progress = 100.0
        job.output = output
        job.updatedAt = now_iso()
        return self.repo.update_job(job)

    def fail(self, job: CloudJob, error: str) -> CloudJob:
        job.status = JobStatus.FAILED
        job.error = error
        job.updatedAt = now_iso()
        return self.repo.update_job(job)

    def get(self, job_id: str) -> CloudJob | None:
        return self.repo.get_job(job_id)


_service: JobService | None = None


def get_job_service() -> JobService:
    global _service
    if _service is None:
        _service = JobService()
    return _service
