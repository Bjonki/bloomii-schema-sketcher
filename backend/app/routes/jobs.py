"""Job status routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..models import CloudJob
from ..services import get_job_service

router = APIRouter()


@router.get("/jobs/{job_id}", response_model=CloudJob)
def get_job(job_id: str) -> CloudJob:
    job = get_job_service().get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job
