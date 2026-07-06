"""Custom Bloomii Hardware MCP Server.

Exposes hardware-only, read-mostly tools over the project's deterministic
systems (revision, knowledge graph, rules, FMEA, traceability, components, PCB,
tests, bring-up, pilot). Operates on the read-only `projectContext` snapshot the
caller provides. `create_proposed_action` returns a PROPOSAL only — never
mutates. Suitable for exposing structured hardware context to external
MCP-compatible clients.
"""

from __future__ import annotations

from .mcp_types import McpToolDescriptor

BLOOMII_TOOLS: list[McpToolDescriptor] = [
    McpToolDescriptor(name="get_current_revision", description="Current hardware revision code + status.", readOnly=True, category="read"),
    McpToolDescriptor(name="query_knowledge_graph", description="Query the hardware knowledge-graph summary.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_design_rule_results", description="Deterministic design-rule results.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_fmea_top_risks", description="Top FMEA risks.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_traceability_gaps", description="Requirement traceability gaps.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_component_mapping", description="Component mapping status.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_pcb_constraints", description="PCB constraints summary.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_test_plan_summary", description="Test plan coverage summary.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_bringup_status", description="Prototype bring-up status.", readOnly=True, category="read"),
    McpToolDescriptor(name="get_pilot_pack_status", description="Pilot manufacturing pack status.", readOnly=True, category="read"),
    McpToolDescriptor(name="create_proposed_action", description="Propose an engineering action (no mutation).", readOnly=False, writeOperation=True, category="propose"),
    McpToolDescriptor(name="export_hardware_review_pack", description="Export a hardware review-pack summary.", readOnly=True, category="export"),
]

_CONTEXT_TOOLS = {
    "get_current_revision": "currentRevision",
    "query_knowledge_graph": "knowledgeGraph",
    "get_design_rule_results": "designRuleResults",
    "get_fmea_top_risks": "fmeaTopRisks",
    "get_traceability_gaps": "traceabilityGaps",
    "get_component_mapping": "componentMapping",
    "get_pcb_constraints": "pcbConstraints",
    "get_test_plan_summary": "testPlan",
    "get_bringup_status": "bringup",
    "get_pilot_pack_status": "pilotPack",
}


def tool_names() -> list[str]:
    return [t.name for t in BLOOMII_TOOLS]


def is_write_tool(tool_name: str) -> bool:
    for t in BLOOMII_TOOLS:
        if t.name == tool_name:
            return t.writeOperation
    return False


def execute_bloomii_tool(tool_name: str, arguments: dict, project_context: dict) -> dict:
    """Execute a hardware-only tool against the read-only project snapshot."""
    if tool_name in _CONTEXT_TOOLS:
        key = _CONTEXT_TOOLS[tool_name]
        value = project_context.get(key)
        return {"tool": tool_name, "value": value, "present": value is not None}

    if tool_name == "create_proposed_action":
        # Returns a proposal record — the caller/user applies it, we never mutate.
        return {
            "tool": tool_name,
            "proposal": {
                "actionType": str(arguments.get("actionType", "note")),
                "title": str(arguments.get("title", "Proposed action"))[:160],
                "description": str(arguments.get("description", ""))[:600],
                "requiresUserApproval": True,
            },
            "note": "Proposal only — no project state was changed.",
        }

    if tool_name == "export_hardware_review_pack":
        rev = project_context.get("currentRevision", {}) or {}
        fmea = project_context.get("fmeaTopRisks", []) or []
        lines = [
            f"# Hardware review pack — {rev.get('code', 'current revision')}",
            f"Status: {rev.get('status', 'unknown')}",
            f"Top FMEA risks: {len(fmea)}",
            "Review sketch only — not manufacturing-ready.",
        ]
        return {"tool": tool_name, "markdown": "\n".join(lines)}

    return {"tool": tool_name, "error": "unknown_tool"}
