"""MCP tool registry + safe invocation.

Exposes a small, hardware-scoped, read-mostly set of tools. Each tool has an
explicit policy gate. Invocation always runs through `evaluate_policy` first —
there is no path to execute an unregistered or ungated tool.
"""

from __future__ import annotations

from typing import Callable

from ..models import CloudProject, McpInvokeResult, McpTool
from ..services import get_artifact_service, get_rag_service
from .policy import evaluate_policy

# --- registry ---------------------------------------------------------------
_TOOLS: dict[str, McpTool] = {
    "list_artifacts": McpTool(
        name="list_artifacts",
        description="List indexed artifacts for a project.",
        category="retrieval",
        requiresApproval=False,
        policyGate="read_only",
    ),
    "search_project": McpTool(
        name="search_project",
        description="Hybrid/vector search over a project's artifacts.",
        category="retrieval",
        requiresApproval=False,
        policyGate="read_only",
    ),
    "get_readiness_summary": McpTool(
        name="get_readiness_summary",
        description="Return a coarse hardware review-readiness summary for a project.",
        category="analysis",
        requiresApproval=False,
        policyGate="read_only",
    ),
    "trigger_reindex": McpTool(
        name="trigger_reindex",
        description="Queue a re-index of all project artifacts (write/side-effect).",
        category="maintenance",
        requiresApproval=True,
        policyGate="write",
    ),
}


def list_tools() -> list[McpTool]:
    return list(_TOOLS.values())


# --- handlers ---------------------------------------------------------------
def _h_list_artifacts(project: CloudProject, _args: dict) -> dict:
    arts = get_artifact_service().list_for_project(project.id)
    return {"artifacts": [a.model_dump() for a in arts], "count": len(arts)}


def _h_search_project(project: CloudProject, args: dict) -> dict:
    query = str(args.get("query", ""))
    chunks = get_rag_service().retrieve(project, query)
    return {"results": chunks[:10], "count": len(chunks)}


def _h_readiness(project: CloudProject, _args: dict) -> dict:
    arts = get_artifact_service().list_for_project(project.id)
    return {
        "projectId": project.id,
        "revision": project.revision,
        "artifactCount": len(arts),
        "note": "Coarse summary — review sketch only, not manufacturing readiness.",
    }


def _h_trigger_reindex(project: CloudProject, _args: dict) -> dict:
    from ..models import JobType
    from ..services import get_job_service

    job = get_job_service().create(project.id, JobType.SEARCH_INDEX_UPDATE, {"artifactIds": []})
    return {"queuedJobId": job.id}


_HANDLERS: dict[str, Callable[[CloudProject, dict], dict]] = {
    "list_artifacts": _h_list_artifacts,
    "search_project": _h_search_project,
    "get_readiness_summary": _h_readiness,
    "trigger_reindex": _h_trigger_reindex,
}


def invoke_tool(tool_name: str, args: dict, project: CloudProject) -> McpInvokeResult:
    """Policy-gated tool invocation. Never executes an ungated/unknown tool."""
    tool = _TOOLS.get(tool_name)
    decision = evaluate_policy(tool, args)
    if not decision.allowed or tool is None:
        return McpInvokeResult(
            tool=tool_name, allowed=False, policyReason=decision.reason, output=None
        )
    handler = _HANDLERS.get(tool_name)
    if handler is None:
        return McpInvokeResult(
            tool=tool_name, allowed=False, policyReason="No handler registered.", output=None
        )
    output = handler(project, args)
    job_id = output.get("queuedJobId") if isinstance(output, dict) else None
    return McpInvokeResult(
        tool=tool_name, allowed=True, policyReason=decision.reason, jobId=job_id, output=output
    )
