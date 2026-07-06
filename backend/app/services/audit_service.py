"""Audit logging for AI and MCP actions.

Every AI job, MCP invocation and policy decision is recorded. Events are kept
in-memory (and would also flow to Application Insights / a durable store in
Azure). Auditing is mandatory for AI + MCP per the security requirements.
"""

from __future__ import annotations

import logging
import threading

from ..models import AuditEvent

logger = logging.getLogger("bloomii.audit")


class AuditService:
    def __init__(self, capacity: int = 1000) -> None:
        self._lock = threading.RLock()
        self._events: list[AuditEvent] = []
        self._capacity = capacity

    def record(
        self,
        *,
        actor: str,
        action: str,
        resource_type: str,
        resource_id: str | None = None,
        project_id: str | None = None,
        outcome: str = "allowed",
        detail: dict | None = None,
    ) -> AuditEvent:
        event = AuditEvent(
            actor=actor,
            action=action,
            resourceType=resource_type,
            resourceId=resource_id,
            projectId=project_id,
            outcome=outcome,
            detail=detail or {},
        )
        with self._lock:
            self._events.append(event)
            if len(self._events) > self._capacity:
                self._events = self._events[-self._capacity :]
        logger.info("audit %s %s %s -> %s", actor, action, resource_type, outcome)
        return event

    def list_events(self, project_id: str | None = None, limit: int = 200) -> list[AuditEvent]:
        with self._lock:
            events = list(reversed(self._events))
        if project_id:
            events = [e for e in events if e.projectId == project_id]
        return events[:limit]


_audit: AuditService | None = None


def get_audit_service() -> AuditService:
    global _audit
    if _audit is None:
        _audit = AuditService()
    return _audit
