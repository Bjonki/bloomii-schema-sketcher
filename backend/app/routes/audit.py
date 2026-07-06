"""Audit event routes."""

from __future__ import annotations

from fastapi import APIRouter

from ..models import AuditEvent
from ..services import get_audit_service

router = APIRouter()


@router.get("/audit/events", response_model=list[AuditEvent])
def list_audit_events(project_id: str | None = None, limit: int = 200) -> list[AuditEvent]:
    return get_audit_service().list_events(project_id=project_id, limit=limit)
