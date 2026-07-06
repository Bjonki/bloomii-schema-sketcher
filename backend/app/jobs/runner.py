"""In-process job runner.

Executes queued jobs. In Azure this same logic runs inside an Azure Function /
Durable Function activity triggered by the queue; locally it runs inline via a
background task so the app works without any queue. Jobs are idempotent.
"""

from __future__ import annotations

import logging

from ..models import CloudJob, JobType
from ..services import get_audit_service, get_job_service, get_project_service

logger = logging.getLogger("bloomii.jobs")


def execute_job(job: CloudJob) -> CloudJob:
    """Run a job to completion, updating status/progress along the way."""
    jobs = get_job_service()
    audit = get_audit_service()
    projects = get_project_service()

    project = projects.get(job.projectId)
    if project is None:
        return jobs.fail(job, f"Project {job.projectId} not found.")

    jobs.mark_running(job)
    try:
        if job.jobType in (JobType.ARTIFACT_INGESTION, JobType.DOCUMENT_PARSE, JobType.SEARCH_INDEX_UPDATE):
            from ..ingestion import run_ingestion

            artifact_ids = list(job.input.get("artifactIds", []))
            output = run_ingestion(job, project, artifact_ids)
        elif job.jobType in (
            JobType.AGENT_RUN,
            JobType.DESIGN_REVIEW,
            JobType.COMPONENT_RESEARCH,
            JobType.DATASHEET_ANALYSIS,
            JobType.EXPERT_FEEDBACK_ANALYSIS,
        ):
            from ..agents import run_agent
            from ..models import AgentType, CloudAIRequest

            agent_type = AgentType(job.input.get("agentType", AgentType.DESIGN_REVIEW.value))
            req = CloudAIRequest(**job.input.get("request", {"projectId": job.projectId}))
            result = run_agent(agent_type, project, req)
            output = result.model_dump()
        else:
            output = {"note": f"No handler for job type {job.jobType.value}"}

        completed = jobs.complete(job, output)
        audit.record(
            actor="system",
            action=f"job.{job.jobType.value}.succeeded",
            resource_type="job",
            resource_id=job.id,
            project_id=job.projectId,
            outcome="allowed",
        )
        return completed
    except Exception as exc:  # noqa: BLE001
        logger.exception("job %s failed", job.id)
        audit.record(
            actor="system",
            action=f"job.{job.jobType.value}.failed",
            resource_type="job",
            resource_id=job.id,
            project_id=job.projectId,
            outcome="error",
            detail={"error": str(exc)},
        )
        return jobs.fail(job, str(exc))
