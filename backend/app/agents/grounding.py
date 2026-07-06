"""Grounding: assemble sources + context for an agent run.

Each run retrieves relevant sources from Azure AI Search (project-scoped),
pulls the relevant read-only context tools, caps the amount of context for cost
control, and labels anything unsupported by evidence as an assumption.
"""

from __future__ import annotations

from ..config import get_settings
from .agent_types import AgentType, GroundingScope
from .tool_registry import ToolContext, run_tool

# Which read-only context tools each agent should consult.
AGENT_CONTEXT_TOOLS: dict[AgentType, list[str]] = {
    AgentType.HARDWARE_DESIGN_REVIEWER: [
        "getCurrentRevision", "getDesignRuleResults", "getFmeaTopRisks", "getPcbConstraints",
        "getElectricalBudget", "getMechanicalConstraints", "getExpertFeedback", "getTraceabilityGaps",
    ],
    AgentType.COMPONENT_DATASHEET_ANALYST: ["getComponentMapping", "queryKnowledgeGraph"],
    AgentType.PCB_CONSTRAINT_REVIEWER: ["getPcbConstraints", "getComponentMapping", "getMechanicalConstraints"],
    AgentType.FIRMWARE_BRINGUP_ASSISTANT: ["getTestPlan", "getSensorQualityStatus", "getDesignRuleResults"],
    AgentType.TEST_PLAN_ANALYST: ["getTestPlan", "getFmeaTopRisks", "getTraceabilityGaps"],
    AgentType.FMEA_RISK_ANALYST: ["getFmeaTopRisks", "queryKnowledgeGraph", "getTestPlan"],
    AgentType.EXPERT_FEEDBACK_TRIAGE: ["getExpertFeedback", "getCurrentRevision"],
    AgentType.MANUFACTURING_PACK_REVIEWER: ["getPilotPackStatus", "getFmeaTopRisks", "getTestPlan"],
    AgentType.COMPLIANCE_PRECHECK_ASSISTANT: ["getPcbConstraints", "getMechanicalConstraints", "getComponentMapping"],
    AgentType.ENGINEERING_COPILOT_CLOUD: ["getCurrentRevision", "getDesignRuleResults", "getFmeaTopRisks"],
}


def gather_grounding(
    agent_type: AgentType,
    project_id: str,
    revision_id: str,
    scope: GroundingScope,
    query: str,
    project_context: dict,
) -> tuple[ToolContext, str]:
    """Run retrieval + context tools; return the tool context and a prompt block."""
    settings = get_settings()
    ctx = ToolContext(
        project_id=project_id,
        grounding_scope=scope,
        project_context={**project_context, "task": query},
        revision_id=revision_id,
    )

    # 1) Knowledge-lake retrieval (real, project-scoped).
    run_tool("searchKnowledgeLake", {"query": query, "topK": settings.agent_max_retrieved_chunks}, ctx)

    # 2) Relevant read-only context tools.
    context_blocks: list[str] = []
    for tool_name in AGENT_CONTEXT_TOOLS.get(agent_type, []):
        result = run_tool(tool_name, {}, ctx)
        value = result.get("value")
        if value:
            context_blocks.append(f"### {tool_name}\n{_truncate(value)}")

    # 3) Format grounded sources.
    source_block = _format_sources(ctx)

    prompt_context = "\n\n".join(
        filter(
            None,
            [
                "## Retrieved sources" if ctx.sources else "## Retrieved sources\n(none indexed)",
                source_block,
                "## Project context (read-only snapshot)" if context_blocks else "",
                "\n\n".join(context_blocks),
            ],
        )
    )
    return ctx, prompt_context


def _format_sources(ctx: ToolContext) -> str:
    if not ctx.sources:
        return "(no indexed sources retrieved)"
    lines = []
    for i, s in enumerate(ctx.sources, start=1):
        loc = s.sectionTitle or ""
        if s.pageNumber:
            loc = f"{loc} p.{s.pageNumber}".strip()
        lines.append(f"[{i}] {s.filename} ({s.artifactType}{f' — {loc}' if loc else ''})\n{s.snippet}")
    return "\n\n".join(lines)


def _truncate(value: object, limit: int = 1500) -> str:
    import json

    try:
        text = value if isinstance(value, str) else json.dumps(value, default=str)
    except Exception:
        text = str(value)
    return text[:limit] + ("…" if len(text) > limit else "")
