"""MCP gateway orchestration.

The single controlled path from Bloomii agents/users to MCP tools. Enforces the
registry + policy + rate limits, records every call in the MCP audit, and runs
approved calls through the sanitizing client. Default deny throughout.
"""

from __future__ import annotations

from .mcp_audit import get_mcp_audit
from .mcp_client import execute_tool
from .mcp_policy import evaluate_gateway_policy
from .mcp_registry import discover_tools, get_gateway_registry
from .mcp_types import (
    ApprovalStatus,
    InvocationStatus,
    InvokeRequest,
    McpInvocation,
    RiskLevel,
    now_iso,
)


def _tool_descriptor(server, tool_name: str):  # noqa: ANN001
    return next((t for t in discover_tools(server) if t.name == tool_name), None)


def _blocked(inv: McpInvocation, reason: str, user_id: str, server) -> McpInvocation:  # noqa: ANN001
    inv.status = InvocationStatus.BLOCKED_BY_POLICY
    inv.policyReason = reason
    inv.updatedAt = now_iso()
    event = get_mcp_audit().record(
        user_id=user_id, project_id=inv.projectId, server_id=inv.serverId, server_name=inv.serverName,
        tool_name=inv.toolName, arguments=inv.arguments, requested_by=inv.requestedBy,
        approval_status=inv.approvalStatus, status=inv.status, risk_level=inv.riskLevel, notes=reason,
    )
    inv.auditEventId = event.id
    get_gateway_registry().add_invocation(inv)
    return inv


def invoke(req: InvokeRequest, user_id: str) -> McpInvocation:
    registry = get_gateway_registry()
    server = registry.get_server(req.serverId)
    inv = McpInvocation(
        projectId=req.projectId, serverId=req.serverId, serverName=server.name if server else req.serverId,
        toolName=req.toolName, arguments=req.arguments, reason=req.reason, requestedBy=req.requestedBy,
    )

    if server is None:
        return _blocked(inv, "Unknown server.", user_id, None)

    tool = _tool_descriptor(server, req.toolName)
    policy = registry.get_policy(req.serverId, req.toolName)

    if not registry.check_rate_limit(server):
        inv.riskLevel = RiskLevel.MEDIUM
        return _blocked(inv, "Rate limit exceeded for this server.", user_id, server)

    decision = evaluate_gateway_policy(server, policy, tool, req.arguments, already_approved=False)
    inv.riskLevel = decision.riskLevel

    if not decision.allowed:
        return _blocked(inv, decision.reason, user_id, server)

    if decision.needs_approval:
        inv.approvalStatus = ApprovalStatus.PENDING
        inv.status = InvocationStatus.QUEUED
        inv.policyReason = decision.reason
        inv.updatedAt = now_iso()
        registry.set_pending_context(inv.id, req.projectContext)
        event = get_mcp_audit().record(
            user_id=user_id, project_id=inv.projectId, server_id=inv.serverId, server_name=inv.serverName,
            tool_name=inv.toolName, arguments=inv.arguments, requested_by=inv.requestedBy,
            approval_status=inv.approvalStatus, status=inv.status, risk_level=inv.riskLevel, notes="Awaiting approval.",
        )
        inv.auditEventId = event.id
        registry.add_invocation(inv)
        return inv

    inv.approvalStatus = ApprovalStatus.NOT_REQUIRED
    return _run(inv, server, tool, policy, req.projectContext, user_id)


def _run(inv: McpInvocation, server, tool, policy, project_context: dict, user_id: str) -> McpInvocation:  # noqa: ANN001
    registry = get_gateway_registry()
    inv.status = InvocationStatus.RUNNING
    inv.updatedAt = now_iso()
    try:
        _sanitized, summary, full_size = execute_tool(server, tool, inv.arguments, project_context, policy.maxResultSize)
        inv.resultSummary = summary
        inv.fullResultRef = f"mcp-result:{inv.id}"
        inv.status = InvocationStatus.SUCCEEDED
        result_size = full_size
    except Exception as exc:  # noqa: BLE001
        inv.status = InvocationStatus.FAILED
        inv.resultSummary = f"Tool execution failed: {exc}"
        result_size = 0

    inv.updatedAt = now_iso()
    event = get_mcp_audit().record(
        user_id=user_id, project_id=inv.projectId, server_id=inv.serverId, server_name=inv.serverName,
        tool_name=inv.toolName, arguments=inv.arguments, requested_by=inv.requestedBy,
        approval_status=inv.approvalStatus, status=inv.status, result_size=result_size, risk_level=inv.riskLevel,
    )
    inv.auditEventId = event.id
    registry.add_invocation(inv)
    return inv


def approve(inv_id: str, user_id: str) -> McpInvocation | None:
    registry = get_gateway_registry()
    inv = registry.get_invocation(inv_id)
    if inv is None:
        return None
    if inv.approvalStatus != ApprovalStatus.PENDING:
        return inv
    server = registry.get_server(inv.serverId)
    tool = _tool_descriptor(server, inv.toolName) if server else None
    policy = registry.get_policy(inv.serverId, inv.toolName)
    if server is None or tool is None or policy is None:
        return _blocked(inv, "Server/tool/policy missing at approval.", user_id, server)

    decision = evaluate_gateway_policy(server, policy, tool, inv.arguments, already_approved=True)
    if not decision.allowed:
        return _blocked(inv, decision.reason, user_id, server)

    inv.approvalStatus = ApprovalStatus.APPROVED
    project_context = registry.get_pending_context(inv_id)
    return _run(inv, server, tool, policy, project_context, user_id)


def reject(inv_id: str, user_id: str, note: str) -> McpInvocation | None:
    registry = get_gateway_registry()
    inv = registry.get_invocation(inv_id)
    if inv is None:
        return None
    inv.approvalStatus = ApprovalStatus.REJECTED
    inv.status = InvocationStatus.BLOCKED_BY_POLICY
    inv.policyReason = note or "Rejected by user."
    inv.updatedAt = now_iso()
    event = get_mcp_audit().record(
        user_id=user_id, project_id=inv.projectId, server_id=inv.serverId, server_name=inv.serverName,
        tool_name=inv.toolName, arguments=inv.arguments, requested_by=inv.requestedBy,
        approval_status=inv.approvalStatus, status=inv.status, risk_level=inv.riskLevel, notes=inv.policyReason,
    )
    inv.auditEventId = event.id
    registry.add_invocation(inv)
    return inv
