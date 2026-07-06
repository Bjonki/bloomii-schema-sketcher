"""Durable-workflow orchestration description.

Long-running work (full artifact ingestion + indexing + downstream agent runs)
is modelled as a Durable Functions orchestration. This module documents the
orchestration shape and provides a synchronous local executor that runs the same
steps in order — so the workflow is testable offline and identical in intent to
the cloud Durable Function.

Cloud mapping (Azure Durable Functions):
  - HTTP starter        -> POST /projects/{id}/ingest enqueues an orchestration
  - Orchestrator        -> fan-out parse activities, then index, then optional
                           design-review agent activity
  - Activities          -> parse_artifact, index_chunks, run_agent
  - Status query         -> GET /jobs/{job_id}
"""

from __future__ import annotations

from dataclasses import dataclass, field

from ..models import CloudJob, CloudProject
from ..services import get_job_service
from .runner import execute_job


@dataclass
class OrchestrationStep:
    name: str
    activity: str
    description: str


@dataclass
class IngestionOrchestration:
    """Declarative description of the ingestion + intelligence workflow."""

    steps: list[OrchestrationStep] = field(default_factory=list)

    @classmethod
    def default(cls) -> "IngestionOrchestration":
        return cls(
            steps=[
                OrchestrationStep("parse", "parse_artifacts", "Extract text via Document Intelligence"),
                OrchestrationStep("chunk", "chunk_text", "Split into overlapping chunks"),
                OrchestrationStep("index", "index_chunks", "Upsert into Azure AI Search"),
                OrchestrationStep("summarize", "optional_agent", "Optional grounded design-review pass"),
            ]
        )


def run_ingestion_workflow(job: CloudJob, _project: CloudProject) -> CloudJob:
    """Local synchronous executor mirroring the Durable orchestration.

    In Azure this is triggered by the queue message and the orchestrator drives
    the activities; locally we run the job runner inline.
    """
    get_job_service()  # ensure services initialized
    return execute_job(job)
