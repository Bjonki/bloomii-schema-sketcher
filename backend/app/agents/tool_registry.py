"""Agent tool registry.

Exposes ONLY safe, read-only internal tools + a `proposeAction` sink. Explicitly
NOT exposed: direct project mutation, arbitrary code execution, unrestricted web
browsing, unrestricted MCP tools, secrets, or filesystem access.

Rich project data (FMEA, tests, PCB, components, electrical, mechanical, sensor
quality, traceability, expert feedback, pilot pack, design-rule results,
knowledge-graph summary) is provided read-only in the request's `projectContext`
snapshot assembled by the frontend. `searchKnowledgeLake` performs real
project-scoped retrieval over Azure AI Search.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .agent_types import AgentSource, ProposedAction, ToolCall, GroundingScope


@dataclass
class ToolContext:
    project_id: str
    grounding_scope: GroundingScope
    project_context: dict
    revision_id: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)
    proposed: list[ProposedAction] = field(default_factory=list)
    sources: list[AgentSource] = field(default_factory=list)


@dataclass
class ToolSpec:
    name: str
    description: str
    kind: str  # "retrieval" | "context" | "sink"
    context_key: str | None = None


# --- registry ---------------------------------------------------------------
TOOL_SPECS: list[ToolSpec] = [
    ToolSpec("searchKnowledgeLake", "Hybrid/vector search over the project knowledge lake.", "retrieval"),
    ToolSpec("queryKnowledgeGraph", "Read the project knowledge-graph summary.", "context", "knowledgeGraph"),
    ToolSpec("getDesignRuleResults", "Read deterministic design-rule results.", "context", "designRuleResults"),
    ToolSpec("getFmeaTopRisks", "Read the top FMEA risks.", "context", "fmeaTopRisks"),
    ToolSpec("getTraceabilityGaps", "Read requirement traceability gaps.", "context", "traceabilityGaps"),
    ToolSpec("getCurrentRevision", "Read the current revision summary.", "context", "currentRevision"),
    ToolSpec("getComponentMapping", "Read the component mapping status.", "context", "componentMapping"),
    ToolSpec("getPcbConstraints", "Read PCB constraints.", "context", "pcbConstraints"),
    ToolSpec("getElectricalBudget", "Read the electrical budget summary.", "context", "electricalBudget"),
    ToolSpec("getMechanicalConstraints", "Read mechanical/enclosure constraints.", "context", "mechanicalConstraints"),
    ToolSpec("getSensorQualityStatus", "Read sensor calibration/quality status.", "context", "sensorQuality"),
    ToolSpec("getTestPlan", "Read the test plan summary.", "context", "testPlan"),
    ToolSpec("getExpertFeedback", "Read expert feedback items.", "context", "expertFeedback"),
    ToolSpec("getPilotPackStatus", "Read pilot manufacturing pack status.", "context", "pilotPack"),
    ToolSpec("proposeAction", "Register a proposed action for user approval.", "sink"),
]

_SPEC_BY_NAME = {s.name: s for s in TOOL_SPECS}

# Tools that are explicitly forbidden (documented denial — never dispatched).
FORBIDDEN_TOOLS = {
    "mutateProject",
    "executeCode",
    "browseWeb",
    "invokeMcpTool",
    "readSecret",
    "readFile",
    "writeFile",
}


def tool_names() -> list[str]:
    return [s.name for s in TOOL_SPECS]


# --- retrieval tool ---------------------------------------------------------
def _search_knowledge_lake(ctx: ToolContext, args: dict) -> dict:
    from ..knowledge import (  # local import to avoid cycles
        RagScope,
        SearchRequest,
        resolve_scope_filters,
        search_knowledge,
    )

    query = str(args.get("query", ctx.project_context.get("task", "")))
    top_k = int(args.get("topK", 8))
    try:
        rag_scope = RagScope(ctx.grounding_scope.value)
    except ValueError:
        rag_scope = RagScope.CURRENT_REVISION
    base = SearchRequest(projectId=ctx.project_id, query=query, topK=top_k, mode="hybrid").filters
    filters = resolve_scope_filters(rag_scope, base, ctx.revision_id or None)
    resp = search_knowledge(
        SearchRequest(projectId=ctx.project_id, query=query, topK=top_k, mode="hybrid", filters=filters)
    )
    sources = [
        AgentSource(
            artifactId=c.artifactId,
            filename=c.filename,
            artifactType=c.artifactType.value,
            sectionTitle=c.sectionTitle,
            pageNumber=c.pageNumber,
            revisionId=c.revisionId,
            score=c.score,
            snippet=c.text[:280],
        )
        for c in resp.results
    ]
    # Merge into the run's grounded sources (dedupe by id+section+page).
    seen = {(s.artifactId, s.sectionTitle, s.pageNumber) for s in ctx.sources}
    for s in sources:
        key = (s.artifactId, s.sectionTitle, s.pageNumber)
        if key not in seen:
            ctx.sources.append(s)
            seen.add(key)
    return {"results": [s.model_dump() for s in sources], "count": len(sources)}


def _context_tool(ctx: ToolContext, key: str) -> dict:
    value = ctx.project_context.get(key)
    return {"key": key, "value": value, "present": value is not None}


def run_tool(name: str, args: dict, ctx: ToolContext) -> dict:
    """Dispatch a tool call. Unknown/forbidden tools are refused (never executed)."""
    if name in FORBIDDEN_TOOLS:
        call = ToolCall(name=name, args=args, ok=False, resultSummary="Refused: tool not permitted.")
        ctx.tool_calls.append(call)
        return {"error": "forbidden_tool"}

    spec = _SPEC_BY_NAME.get(name)
    if spec is None:
        call = ToolCall(name=name, args=args, ok=False, resultSummary="Refused: unknown tool.")
        ctx.tool_calls.append(call)
        return {"error": "unknown_tool"}

    if spec.kind == "retrieval":
        result = _search_knowledge_lake(ctx, args)
        ctx.tool_calls.append(ToolCall(name=name, args=args, ok=True, resultSummary=f"{result['count']} sources"))
        return result

    if spec.kind == "context" and spec.context_key:
        result = _context_tool(ctx, spec.context_key)
        ctx.tool_calls.append(
            ToolCall(name=name, args=args, ok=True, resultSummary="present" if result["present"] else "absent")
        )
        return result

    if spec.kind == "sink":  # proposeAction handled by the orchestrator directly
        ctx.tool_calls.append(ToolCall(name=name, args=args, ok=True, resultSummary="proposal registered"))
        return {"ok": True}

    return {"error": "unhandled_tool"}


# Convenience typed getter used by deterministic analyzers.
def ctx_get(ctx: ToolContext, key: str, default: Any = None) -> Any:
    return ctx.project_context.get(key, default)
