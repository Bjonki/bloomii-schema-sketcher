"""Azure AI Hardware Agent Orchestrator routes.

Grounded, cited, proposal-only cloud agents. Project-scoped and fully audited
(input, sources, model/deployment, output, proposed actions, approvals/rejects).
Agents never mutate project state — the frontend applies approved actions locally.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..agents import (
    ActionStatus,
    AgentRun,
    AgentRunRequest,
    DailyLimitExceeded,
    get_agent_run_store,
    run_agent_orchestration,
)
from ..agents.agent_types import AGENT_LABELS, ActionDecision
from ..agents.intent_router import run_ask
from ..agents.intent_types import AskRequest, AskResponse
from ..agents.tool_registry import TOOL_SPECS
from ..auth import Principal, get_principal
from ..azure.openai_client import LiveAiRequiredError
from ..services import get_audit_service, get_project_service

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _require_run(run_id: str) -> AgentRun:
    run = get_agent_run_store().get(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Agent run not found.")
    return run


@router.get("/agents/catalog")
def catalog() -> dict:
    """Agent types + tool registry for the UI (no secrets)."""
    return {
        "agents": [{"type": t.value, "label": label} for t, label in AGENT_LABELS.items()],
        "tools": [{"name": s.name, "description": s.description, "kind": s.kind} for s in TOOL_SPECS],
    }


@router.post("/agents/run", response_model=AgentRun)
def run(req: AgentRunRequest, principal: Principal = Depends(get_principal)) -> AgentRun:
    _require_project(req.projectId)
    try:
        agent_run = run_agent_orchestration(req)
    except DailyLimitExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except LiveAiRequiredError as exc:
        raise HTTPException(status_code=502, detail=f"Live AI required but unavailable: {exc.reason}") from exc

    event = get_audit_service().record(
        actor=principal.id,
        action="agent.run",
        resource_type="agent_run",
        resource_id=agent_run.id,
        project_id=req.projectId,
        detail={
            "agentType": req.agentType.value,
            "groundingScope": req.groundingScope.value,
            "input": req.input[:500],
            "model": agent_run.costEstimate.model,
            "deployment": agent_run.costEstimate.deployment,
            "sources": [s.filename for s in agent_run.retrievedSources],
            "toolCalls": [t.name for t in agent_run.toolCalls],
            "proposedActions": [{"id": a.id, "type": a.actionType.value, "title": a.title} for a in agent_run.proposedActions],
            "usedLiveModel": agent_run.costEstimate.usedLiveModel,
        },
    )
    if agent_run.aiProvenance is not None:
        agent_run.aiProvenance.auditEventId = event.id
    return agent_run


@router.post("/agents/ask", response_model=AskResponse)
def ask(req: AskRequest, principal: Principal = Depends(get_principal)) -> AskResponse:
    """Primary conversational assistant.

    Classifies intent, scope-guards out-of-scope requests (no hardware tools, no
    findings, no proposals), routes hardware/product questions to the right
    specialist capability, and answers in Bloomii's grounded voice. Proposals stay
    proposals — nothing here mutates project state.
    """
    _require_project(req.projectId)
    try:
        result = run_ask(req)
    except LiveAiRequiredError as exc:
        raise HTTPException(status_code=502, detail=f"Live AI required but unavailable: {exc.reason}") from exc

    event = get_audit_service().record(
        actor=principal.id,
        action="agent.ask",
        resource_type="ai_request",
        project_id=req.projectId,
        outcome="blocked" if result.scopeGuarded else "allowed",
        detail={
            "intent": result.intent.intent.value,
            "responseMode": result.intent.responseMode.value,
            "recommendedAgent": result.intent.recommendedAgent.value if result.intent.recommendedAgent else None,
            "scopeGuarded": result.scopeGuarded,
            "provider": result.aiProvenance.provider if result.aiProvenance else None,
            "liveModelCall": result.aiProvenance.liveModelCall if result.aiProvenance else False,
            "proposedActions": [a.title for a in result.proposedActions],
        },
    )
    if result.aiProvenance is not None:
        result.aiProvenance.auditEventId = event.id
    return result


@router.get("/agents/runs", response_model=list[AgentRun])
def list_runs(project_id: str, limit: int = 50) -> list[AgentRun]:
    _require_project(project_id)
    return get_agent_run_store().list_for_project(project_id, limit=limit)


@router.get("/agents/runs/{run_id}", response_model=AgentRun)
def get_run(run_id: str) -> AgentRun:
    return _require_run(run_id)


def _decide(run_id: str, action_id: str, approve: bool, principal: Principal, note: str) -> AgentRun:
    run = _require_run(run_id)
    action = next((a for a in run.proposedActions if a.id == action_id), None)
    if action is None:
        raise HTTPException(status_code=404, detail="Proposed action not found.")
    action.status = ActionStatus.APPROVED if approve else ActionStatus.REJECTED
    get_agent_run_store().update(run)
    get_audit_service().record(
        actor=principal.id,
        action="agent.action.approve" if approve else "agent.action.reject",
        resource_type="proposed_action",
        resource_id=action_id,
        project_id=run.projectId,
        outcome="allowed",
        detail={"runId": run_id, "actionType": action.actionType.value, "title": action.title, "note": note},
    )
    return run


@router.post("/agents/runs/{run_id}/actions/{action_id}/approve", response_model=AgentRun)
def approve_action(run_id: str, action_id: str, decision: ActionDecision | None = None, principal: Principal = Depends(get_principal)) -> AgentRun:
    return _decide(run_id, action_id, True, principal, (decision.note if decision else ""))


@router.post("/agents/runs/{run_id}/actions/{action_id}/reject", response_model=AgentRun)
def reject_action(run_id: str, action_id: str, decision: ActionDecision | None = None, principal: Principal = Depends(get_principal)) -> AgentRun:
    return _decide(run_id, action_id, False, principal, (decision.note if decision else ""))


@router.post("/agents/runs/{run_id}/export")
def export_run(run_id: str, principal: Principal = Depends(get_principal)) -> dict:
    run = _require_run(run_id)
    get_audit_service().record(
        actor=principal.id,
        action="agent.run.export",
        resource_type="agent_run",
        resource_id=run_id,
        project_id=run.projectId,
    )
    return {"filename": f"agent_run_{run.agentType.value}_{run.id}.md", "content": _render_markdown(run)}


def _render_markdown(run: AgentRun) -> str:
    lines = [
        f"# Agent run — {AGENT_LABELS.get(run.agentType, run.agentType.value)}",
        "",
        f"Run `{run.id}` · project `{run.projectId}` · rev {run.revisionId or '—'} · scope {run.groundingScope.value}",
        f"Provider {run.provider} · model {run.costEstimate.model} · "
        f"{'live model' if run.costEstimate.usedLiveModel else 'offline deterministic'} · "
        f"{run.costEstimate.retrievedChunks} sources",
        "",
        f"**Task:** {run.input or '(default)'}",
        "",
        "## Summary",
        "",
        run.output.summary or "(none)",
    ]
    if run.output.blockers:
        lines += ["", "## Blockers", "", *[f"- {b}" for b in run.output.blockers]]
    if run.output.warnings:
        lines += ["", "## Warnings", "", *[f"- {w}" for w in run.output.warnings]]
    if run.output.suggestedChanges:
        lines += ["", "## Suggested changes", "", *[f"- {c}" for c in run.output.suggestedChanges]]
    if run.output.assumptions:
        lines += ["", "## Unsupported assumptions", "", *[f"- {a}" for a in run.output.assumptions]]
    if run.retrievedSources:
        lines += ["", "## Sources", ""]
        for i, s in enumerate(run.retrievedSources, start=1):
            loc = s.sectionTitle or ""
            if s.pageNumber:
                loc = f"{loc} p.{s.pageNumber}".strip()
            lines.append(f"{i}. {s.filename} ({s.artifactType}{f' — {loc}' if loc else ''}) score {s.score:.3f}")
    if run.proposedActions:
        lines += ["", "## Proposed actions", ""]
        for a in run.proposedActions:
            lines.append(f"- [{a.status.value}] **{a.actionType.value}** — {a.title} ({a.confidence}) — {a.rationale}")
    lines += ["", "_Cloud agent output augments deterministic validation. Proposals require user approval. "
              "Not verified specs, safety or compliance._"]
    return "\n".join(lines)
