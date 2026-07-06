"""Agent orchestrator.

Runs a grounded agent: gather sources + context, synthesize a narrative via the
provider (Foundry or Azure OpenAI, deterministic fallback offline), and derive
grounded, cited PROPOSED ACTIONS deterministically from the project context.
Nothing is mutated — proposals await user approval.
"""

from __future__ import annotations

from .agent_runs import get_agent_run_store
from .agent_types import (
    ActionType,
    AgentOutput,
    AgentRun,
    AgentRunRequest,
    AgentSource,
    AgentStatus,
    AgentType,
    CostEstimate,
    ProposedAction,
    now_iso,
)
from .foundry_provider import get_provider
from .grounding import gather_grounding
from .prompts import system_prompt
from .provenance import provenance_from_chat
from .tool_registry import ToolContext, ctx_get


class DailyLimitExceeded(Exception):
    pass


def run_agent_orchestration(req: AgentRunRequest) -> AgentRun:
    from ..config import get_settings

    settings = get_settings()
    store = get_agent_run_store()

    # Cost control: daily run limit per project.
    if settings.agent_daily_run_limit is not None and store.daily_count(req.projectId) >= settings.agent_daily_run_limit:
        raise DailyLimitExceeded(f"Daily agent run limit ({settings.agent_daily_run_limit}) reached for this project.")

    run = AgentRun(
        projectId=req.projectId,
        revisionId=req.revisionId,
        agentType=req.agentType,
        input=req.input,
        groundingScope=req.groundingScope,
        status=AgentStatus.RUNNING,
    )

    # 1) Grounding: retrieve sources + read-only context.
    ctx, context_block = gather_grounding(
        req.agentType, req.projectId, req.revisionId, req.groundingScope, req.input, req.projectContext
    )

    # 2) Narrative synthesis via provider.
    provider = get_provider()
    sys = system_prompt(req.agentType)
    user = (
        f"Engineer task: {req.input or '(default review)'}\n\n"
        f"{context_block}\n\n"
        "Write: (1) a short summary, (2) BLOCKERS, (3) WARNINGS, (4) SUGGESTED CHANGES. "
        "Cite sources as [n]. Label anything not evidenced as 'ASSUMPTION:'."
    )
    chat = provider.chat(sys, user, max_tokens=settings.agent_max_output_tokens, require_live=req.requireLiveAi)

    # 3) Deterministic analysis -> blockers/warnings + proposed actions.
    output, proposals = _analyze(req.agentType, ctx, chat.text)

    run.retrievedSources = ctx.sources
    run.toolCalls = ctx.tool_calls
    run.output = output
    run.proposedActions = proposals
    run.provider = provider.name
    run.costEstimate = CostEstimate(
        model=chat.model,
        deployment=settings.azure_openai_deployment,
        promptTokensEstimate=chat.prompt_tokens_estimate,
        completionTokensEstimate=chat.completion_tokens_estimate,
        retrievedChunks=len(ctx.sources),
        usedLiveModel=chat.used_live_model,
        note="Estimate only — actual usage billed by Azure." if chat.used_live_model else "Offline deterministic run — no billable tokens.",
    )
    run.aiProvenance = provenance_from_chat(
        chat,
        rag_used=True,
        search_used=settings.search_configured,
        grounded_count=len(ctx.sources),
    )
    run.status = AgentStatus.NEEDS_REVIEW if proposals else AgentStatus.SUCCEEDED
    run.completedAt = now_iso()

    store.add(run)
    store.increment_daily(req.projectId)
    return run


# --------------------------------------------------------------- analyzers ----
def _top_sources(ctx: ToolContext, n: int = 3) -> list[AgentSource]:
    return ctx.sources[:n]


def _mk(
    action_type: ActionType,
    title: str,
    *,
    module: str,
    description: str = "",
    rationale: str = "",
    confidence: str = "medium",
    citations: list[AgentSource] | None = None,
    payload: dict | None = None,
    target_ids: list[str] | None = None,
) -> ProposedAction:
    return ProposedAction(
        actionType=action_type,
        title=title,
        description=description,
        targetModule=module,
        targetIds=target_ids or [],
        confidence=confidence,
        rationale=rationale,
        sourceCitations=citations or [],
        payload=payload or {},
    )


def _summarize(text: str) -> str:
    for line in text.splitlines():
        if line.strip():
            return line.strip()[:400]
    return text.strip()[:400]


def _as_list(value) -> list:  # noqa: ANN001
    if isinstance(value, list):
        return value
    if value is None:
        return []
    return [value]


def _analyze(agent_type: AgentType, ctx: ToolContext, narrative: str) -> tuple[AgentOutput, list[ProposedAction]]:
    out = AgentOutput(summary=_summarize(narrative))
    proposals: list[ProposedAction] = []
    cites = _top_sources(ctx)

    if agent_type == AgentType.HARDWARE_DESIGN_REVIEWER:
        pcb = ctx_get(ctx, "pcbConstraints", {}) or {}
        if int(pcb.get("criticalCount", 0)) > 0:
            out.blockers.append(f"{pcb.get('criticalCount')} critical PCB constraint(s) open before PCB prep.")
        fmea = _as_list(ctx_get(ctx, "fmeaTopRisks"))
        for r in fmea[:3]:
            if not r.get("hasTest", False) and r.get("criticality") in ("critical", "high"):
                out.warnings.append(f"FMEA {r.get('code','?')} ({r.get('failureMode','')}) lacks a test.")
                proposals.append(_mk(
                    ActionType.CREATE_TEST_CASE,
                    f"Add test for {r.get('code','FMEA risk')}",
                    module="test_plan",
                    description=f"Cover failure mode: {r.get('failureMode','')}",
                    rationale="High/critical FMEA risk without linked test.",
                    citations=cites,
                    payload={"title": f"Verify: {r.get('failureMode','')}", "purpose": r.get("failureMode", "")},
                ))
        ef = ctx_get(ctx, "expertFeedback", {}) or {}
        if int(ef.get("unresolvedCritical", 0)) > 0:
            out.blockers.append(f"{ef.get('unresolvedCritical')} unresolved critical expert-feedback item(s).")
        if not out.blockers and not out.warnings:
            out.suggestedChanges.append("No hard blockers detected in the provided context; confirm with an expert review.")

    elif agent_type == AgentType.COMPONENT_DATASHEET_ANALYST:
        cm = ctx_get(ctx, "componentMapping", {}) or {}
        for block in _as_list(cm.get("unmappedCritical"))[:4]:
            proposals.append(_mk(
                ActionType.UPDATE_COMPONENT_NOTE,
                f"Confirm exact part for {block}",
                module="components",
                rationale="Critical block without a selected/confirmed part.",
                citations=cites,
                payload={"note": f"Datasheet analysis: confirm exact part + footprint for {block} before PCB."},
            ))
        if cites:
            out.suggestedChanges.append("Datasheet sources retrieved — extract V/I, package, interface and environmental limits into the component note.")

    elif agent_type == AgentType.PCB_CONSTRAINT_REVIEWER:
        pcb = ctx_get(ctx, "pcbConstraints", {}) or {}
        for missing in _as_list(pcb.get("missing"))[:4]:
            proposals.append(_mk(
                ActionType.CREATE_PCB_CONSTRAINT,
                f"Add PCB constraint: {missing}",
                module="pcb",
                rationale="Recommended constraint not present.",
                citations=cites,
                payload={"title": str(missing), "description": str(missing)},
            ))
        out.warnings.extend(f"Missing PCB constraint area: {m}" for m in _as_list(pcb.get("missing"))[:4])

    elif agent_type == AgentType.FIRMWARE_BRINGUP_ASSISTANT:
        sq = ctx_get(ctx, "sensorQuality", {}) or {}
        if int(sq.get("criticalOrError", 0)) > 0:
            out.warnings.append("Sensor quality has critical/error items — verify soil ADC (ADC1) and I2C handling in bring-up.")
        proposals.append(_mk(
            ActionType.CREATE_TEST_CASE,
            "Add Wi-Fi reconnect + telemetry bring-up test",
            module="test_plan",
            rationale="Firmware bring-up should verify reconnect and telemetry payload.",
            citations=cites,
            payload={"title": "Wi-Fi reconnect + telemetry payload bring-up", "purpose": "Verify reconnect and telemetry after drop."},
        ))

    elif agent_type == AgentType.TEST_PLAN_ANALYST:
        for r in _as_list(ctx_get(ctx, "fmeaTopRisks"))[:5]:
            if not r.get("hasTest", False):
                proposals.append(_mk(
                    ActionType.CREATE_TEST_CASE,
                    f"Test for {r.get('code','risk')}",
                    module="test_plan",
                    rationale="Top FMEA risk lacks test coverage.",
                    citations=cites,
                    payload={"title": f"Verify: {r.get('failureMode','')}", "purpose": r.get("failureMode", "")},
                ))
        for gap in _as_list(ctx_get(ctx, "traceabilityGaps"))[:3]:
            out.warnings.append(f"Traceability gap: {gap.get('requirementCode', gap)}")

    elif agent_type == AgentType.FMEA_RISK_ANALYST:
        graph = ctx_get(ctx, "knowledgeGraph", {}) or {}
        candidates = _as_list(graph.get("suggestedFailureModes")) or ["Soil probe corrosion over seasons", "Condensation on PCB in high RH"]
        for fm in candidates[:3]:
            proposals.append(_mk(
                ActionType.CREATE_FMEA_ITEM,
                f"Consider failure mode: {fm}",
                module="fmea",
                rationale="Suggested from knowledge graph / domain patterns; confirm applicability.",
                confidence="low",
                citations=cites,
                payload={"failureMode": str(fm)},
            ))
        out.assumptions.append("Suggested failure modes are candidates from domain patterns — validate before scoring S/O/D.")

    elif agent_type == AgentType.EXPERT_FEEDBACK_TRIAGE:
        ef = ctx_get(ctx, "expertFeedback", {}) or {}
        raw = ef.get("rawFeedbackText") or ""
        if raw:
            proposals.append(_mk(
                ActionType.CREATE_EXPERT_FEEDBACK_ITEM,
                "Import + classify pasted expert feedback",
                module="expert_feedback",
                rationale="Triage pasted feedback into the action register.",
                citations=cites,
                payload={"rawText": raw},
            ))
        out.suggestedChanges.append("Classify each feedback point by subsystem + severity and link to tests/PCB/FMEA.")

    elif agent_type == AgentType.MANUFACTURING_PACK_REVIEWER:
        pp = ctx_get(ctx, "pilotPack", {}) or {}
        for gate in _as_list(pp.get("blockingGates"))[:5]:
            out.blockers.append(f"Stop gate: {gate.get('title', gate) if isinstance(gate, dict) else gate}")
        if pp.get("readinessLabel"):
            out.summary = f"{out.summary} Pilot readiness: {pp.get('readinessLabel')}."
        if out.blockers:
            proposals.append(_mk(
                ActionType.CREATE_REVISION_CHANGE,
                "Log a change to clear pilot stop gates",
                module="revisions",
                rationale="Blocking stop gates must be resolved before pilot manufacture.",
                citations=cites,
                payload={"summary": "Resolve pilot stop gates", "reason": "risk_mitigation"},
            ))

    elif agent_type == AgentType.COMPLIANCE_PRECHECK_ASSISTANT:
        questions = [
            "Is the ESP32 module pre-certified (FCC/CE) for the intended market, and is the antenna keepout respected?",
            "Are enclosure materials RoHS/REACH-aware for a greenhouse (humidity/UV) environment?",
            "Is ESD protection considered on externally-accessible connectors (USB-C, soil probe)?",
        ]
        out.warnings.extend(questions)
        out.assumptions.append("These are AWARENESS questions only — not legal advice or certification claims.")
        proposals.append(_mk(
            ActionType.CREATE_EXPERT_FEEDBACK_ITEM,
            "Raise compliance awareness questions with a qualified expert",
            module="expert_feedback",
            confidence="low",
            rationale="Compliance requires qualified review; capture as questions.",
            payload={"rawText": "\n".join(questions)},
        ))

    else:  # ENGINEERING_COPILOT_CLOUD
        if cites:
            out.suggestedChanges.append("Review the cited sources and capture any decision or open question.")
        else:
            out.assumptions.append("No indexed sources retrieved — answer is not source-grounded.")

    if not proposals:
        proposals.append(_mk(
            ActionType.NO_ACTION,
            "No proposed change",
            module="",
            rationale="Nothing actionable derived from the provided context.",
            confidence="low",
        ))
    return out, proposals


def analyze_context(
    agent_type: AgentType, ctx: ToolContext, narrative: str
) -> tuple[AgentOutput, list[ProposedAction]]:
    """Public wrapper around the deterministic analyzer.

    Lets the primary assistant (/agents/ask) reuse the same grounded blocker /
    warning / proposal derivation the specialist orchestrator uses, without
    duplicating logic.
    """
    return _analyze(agent_type, ctx, narrative)
