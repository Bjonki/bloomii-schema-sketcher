"""Concrete hardware-intelligence agents and dispatch."""

from __future__ import annotations

from ..models import AgentRunResult, AgentType, CloudAIRequest, CloudProject
from .base import AgentSpec, HardwareAgent

DESIGN_REVIEW = AgentSpec(
    agent_type=AgentType.DESIGN_REVIEW,
    system_prompt=(
        "You are a senior hardware design reviewer. Critically review the Bloomii "
        "greenhouse sensor design for power integrity, ESP32 realism, sensor "
        "front-ends (soil ADC, I2C pull-ups), connectors, RF/antenna keep-out, "
        "test coverage and expert-review readiness. Flag risks and MVP scope creep."
    ),
)

COMPONENT_RESEARCH = AgentSpec(
    agent_type=AgentType.COMPONENT_RESEARCH,
    system_prompt=(
        "You are a component selection engineer. Given the design context, "
        "recommend concrete candidate parts (with rationale, maturity and "
        "trade-offs) for unmapped or risky blocks. Note where an exact part must "
        "be confirmed before PCB. Prefer parts suitable for a low-volume pilot."
    ),
)

DATASHEET_ANALYSIS = AgentSpec(
    agent_type=AgentType.DATASHEET_ANALYSIS,
    system_prompt=(
        "You are a datasheet analyst. Extract the electrically-relevant facts "
        "(supply range, current, interface, timing, thermal, footprint, ADC "
        "channel constraints) from the provided datasheet context and relate them "
        "to the Bloomii design. Highlight anything that conflicts with the design."
    ),
)

EXPERT_FEEDBACK_ANALYSIS = AgentSpec(
    agent_type=AgentType.EXPERT_FEEDBACK_ANALYSIS,
    system_prompt=(
        "You are triaging expert review feedback. Classify each point by "
        "subsystem and severity, and propose concrete engineering actions "
        "(test, PCB constraint, component change, FMEA item). Keep it actionable."
    ),
)

_SPECS = {
    AgentType.DESIGN_REVIEW: DESIGN_REVIEW,
    AgentType.COMPONENT_RESEARCH: COMPONENT_RESEARCH,
    AgentType.DATASHEET_ANALYSIS: DATASHEET_ANALYSIS,
    AgentType.EXPERT_FEEDBACK_ANALYSIS: EXPERT_FEEDBACK_ANALYSIS,
}


def run_agent(
    agent_type: AgentType, project: CloudProject, req: CloudAIRequest
) -> AgentRunResult:
    """Dispatch to the requested agent (defaults to design review)."""
    spec = _SPECS.get(agent_type, DESIGN_REVIEW)
    return HardwareAgent(spec).run(project, req)
