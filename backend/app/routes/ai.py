"""AI routes: RAG query + hardware-intelligence agents.

Every AI action is audited. Paid model calls only happen here (backend), never
from the frontend. Offline, the underlying clients return deterministic output.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..agents import run_agent
from ..auth import Principal, get_principal
from ..azure import get_openai_client
from ..azure.openai_client import LiveAiRequiredError
from ..models import (
    AgentRunResult,
    AgentType,
    AiProvenance,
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


def _audit_ai(principal: Principal, action: str, req: CloudAIRequest, *, provenance: AiProvenance | None = None):
    detail = {
        "agentType": req.agentType.value,
        "scope": req.contextScope.value,
        "requireLiveAi": req.requireLiveAi,
    }
    if provenance is not None:
        detail.update(
            provider=provenance.provider,
            liveModelCall=provenance.liveModelCall,
            fallbackUsed=provenance.fallbackUsed,
            model=provenance.modelName,
        )
    return get_audit_service().record(
        actor=principal.id,
        action=action,
        resource_type="ai_request",
        project_id=req.projectId,
        outcome="error" if (provenance and provenance.fallbackUsed) else "allowed",
        detail=detail,
    )


@router.post("/ai/rag/query", response_model=RagQueryResult)
def rag_query(req: CloudAIRequest, principal: Principal = Depends(get_principal)) -> RagQueryResult:
    project = _require_project(req.projectId)
    try:
        result = get_rag_service().query(project, req.query, require_live=req.requireLiveAi)
    except LiveAiRequiredError as exc:
        raise HTTPException(status_code=502, detail=f"Live AI required but unavailable: {exc.reason}") from exc
    event = _audit_ai(principal, "ai.rag.query", req, provenance=result.aiProvenance)
    if result.aiProvenance is not None:
        result.aiProvenance.auditEventId = event.id
    return result


def _run(req: CloudAIRequest, agent_type: AgentType, principal: Principal, action: str) -> AgentRunResult:
    project = _require_project(req.projectId)
    req.agentType = agent_type
    try:
        result = run_agent(agent_type, project, req)
    except LiveAiRequiredError as exc:
        raise HTTPException(status_code=502, detail=f"Live AI required but unavailable: {exc.reason}") from exc
    event = _audit_ai(principal, action, req, provenance=result.aiProvenance)
    if result.aiProvenance is not None:
        result.aiProvenance.auditEventId = event.id
    return result


@router.get("/ai/verify", response_model=AiProvenance)
def verify_ai(requireLive: bool = False, principal: Principal = Depends(get_principal)) -> AiProvenance:
    """Probe the live AI path with a tiny prompt and report honest provenance.

    Pass ?requireLive=true to get a 502 (instead of a fallback record) when the
    live Azure OpenAI call is not actually working.
    """
    client = get_openai_client()
    try:
        outcome = client.chat_detailed(
            "You are a connectivity probe. Reply with the single token: OK",
            "OK",
            max_tokens=5,
            require_live=requireLive,
        )
    except LiveAiRequiredError as exc:
        raise HTTPException(status_code=502, detail=f"Live AI required but unavailable: {exc.reason}") from exc
    prov = AiProvenance(
        provider="azure_openai" if outcome.live else ("fallback" if outcome.fallback_used else "unknown"),
        deploymentName=outcome.deployment,
        modelName=outcome.model,
        apiVersion=outcome.api_version,
        liveModelCall=outcome.live,
        fallbackUsed=outcome.fallback_used,
        fallbackReason=outcome.fallback_reason,
        requestId=outcome.request_id,
        promptTokens=outcome.prompt_tokens,
        completionTokens=outcome.completion_tokens,
        totalTokens=outcome.total_tokens,
        latencyMs=outcome.latency_ms,
    )
    event = get_audit_service().record(
        actor=principal.id,
        action="ai.verify",
        resource_type="ai_request",
        outcome="allowed" if outcome.live else "error",
        detail={"provider": prov.provider, "liveModelCall": prov.liveModelCall, "model": prov.modelName},
    )
    prov.auditEventId = event.id
    return prov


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
