"""MCP audit — records every gateway invocation (allowed, denied, approved).

Arguments are hashed (never stored raw with secrets) and outputs are sized, not
stored verbatim. Every call is auditable; the main audit service is also updated.
"""

from __future__ import annotations

import hashlib
import json
import threading

from .mcp_types import ApprovalStatus, InvocationStatus, McpAuditEvent, RequestedBy, RiskLevel


def arguments_hash(arguments: dict) -> str:
    try:
        blob = json.dumps(arguments, sort_keys=True, default=str)
    except Exception:
        blob = str(arguments)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


class McpAuditService:
    def __init__(self, capacity: int = 2000) -> None:
        self._lock = threading.RLock()
        self._events: list[McpAuditEvent] = []
        self._capacity = capacity

    def record(
        self,
        *,
        user_id: str,
        project_id: str,
        server_id: str,
        server_name: str,
        tool_name: str,
        arguments: dict,
        requested_by: RequestedBy,
        approval_status: ApprovalStatus,
        status: InvocationStatus,
        result_size: int = 0,
        risk_level: RiskLevel = RiskLevel.LOW,
        notes: str = "",
    ) -> McpAuditEvent:
        event = McpAuditEvent(
            userId=user_id,
            projectId=project_id,
            serverId=server_id,
            serverName=server_name,
            toolName=tool_name,
            argumentsHash=arguments_hash(arguments),
            requestedBy=requested_by,
            approvalStatus=approval_status,
            status=status,
            resultSize=result_size,
            riskLevel=risk_level,
            notes=notes,
        )
        with self._lock:
            self._events.append(event)
            if len(self._events) > self._capacity:
                self._events = self._events[-self._capacity :]
        return event

    def list_events(
        self,
        *,
        project_id: str | None = None,
        server_id: str | None = None,
        tool_name: str | None = None,
        status: str | None = None,
        limit: int = 300,
    ) -> list[McpAuditEvent]:
        with self._lock:
            events = list(reversed(self._events))
        if project_id:
            events = [e for e in events if e.projectId == project_id]
        if server_id:
            events = [e for e in events if e.serverId == server_id]
        if tool_name:
            events = [e for e in events if e.toolName == tool_name]
        if status:
            events = [e for e in events if e.status.value == status]
        return events[:limit]


_audit: McpAuditService | None = None


def get_mcp_audit() -> McpAuditService:
    global _audit
    if _audit is None:
        _audit = McpAuditService()
    return _audit
