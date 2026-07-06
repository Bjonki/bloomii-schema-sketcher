"""AI routes: RAG query + hardware-intelligence agents.

Every AI action is audited. Paid model calls only happen here (backend), never
from the frontend. Offline, the underlying clients return deterministic output.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..agents import run_agent
from ..auth import Principal, get_principal
from ..models import (
    AgentRunResult,
    AgentType,
    CloudAIRequest,
    CloudProject,
    RagQueryResult,
)
from ..services import get_audit_service, get_project_service, get_rag_service

router = APIRouter()


def _require_project(project_id: str) -> CloudProject:
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _audit_ai(principal: Principal, action: str, req: CloudAIRequest) -> None:
    get_audit_service().record(
        actor=principal.id,
        action=action,
        resource_type="ai_request",
        project_id=req.projectId,
        detail={"agentType": req.agentType.value, "scope": req.contextScope.value},
    )


@router.post("/ai/rag/query", response_model=RagQueryResult)
def rag_query(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> RagQueryResult:
    project = _require_project(req.projectId)
    _audit_ai(principal, "ai.rag.query", req)
    return get_rag_service().query(project, req.query)


def _run(req: CloudAIRequest, agent_type: AgentType, principal: Principal, action: str) -> AgentRunResult:
    project = _require_project(req.projectId)
    req.agentType = agent_type
    _audit_ai(principal, action, req)
    return run_agent(agent_type, project, req)


@router.post("/ai/agents/run", response_model=AgentRunResult)
def agents_run(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> AgentRunResult:
    return _run(req, req.agentType, principal, "ai.agents.run")


@router.post("/ai/design-review", response_model=AgentRunResult)
def design_review(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> AgentRunResult:
    return _run(req, AgentType.DESIGN_REVIEW, principal, "ai.design_review")


@router.post("/ai/component-research", response_model=AgentRunResult)
def component_research(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> AgentRunResult:
    return _run(req, AgentType.COMPONENT_RESEARCH, principal, "ai.component_research")


@router.post("/ai/datasheet-analyze", response_model=AgentRunResult)
def datasheet_analyze(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> AgentRunResult:
    return _run(req, AgentType.DATASHEET_ANALYSIS, principal, "ai.datasheet_analyze")


@router.post("/ai/expert-feedback-analyze", response_model=AgentRunResult)
def expert_feedback_analyze(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> AgentRunResult:
    return _run(req, AgentType.EXPERT_FEEDBACK_ANALYSIS, principal, "ai.expert_feedback_analyze")
