"""AI-Enhanced Engineering Reasoning routes.

Project-scoped, audited, hardware-only. Every capability grounds in retrieved
sources + the provided deterministic context, cites sources, and produces
PROPOSALS only — never mutating project state or overriding deterministic rules.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..ai_reasoning import (
    ReasoningRequest,
    ReasoningResult,
    analyze_test_gaps,
    enrich_fmea,
    explain_pcb_blockers,
    explain_rule,
    suggest_rules,
    summarize_impact,
)
from ..auth import Principal, get_principal
from ..services import get_audit_service, get_project_service

router = APIRouter()


def _require_project(project_id: str):
    project = get_project_service().get(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project


def _run(req: ReasoningRequest, fn, action: str, principal: Principal) -> ReasoningResult:
    _require_project(req.projectId)
    result = fn(req)
    get_audit_service().record(
        actor=principal.id,
        action=action,
        resource_type="ai_reasoning",
        project_id=req.projectId,
        detail={
            "kind": result.kind.value,
            "proposals": len(result.proposals),
            "sources": [s.filename for s in result.sourceCitations],
            "usedLiveModel": result.usedLiveModel,
        },
    )
    return result


@router.post("/ai-reasoning/rules/explain", response_model=ReasoningResult)
def rules_explain(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, explain_rule, "ai_reasoning.rules.explain", principal)


@router.post("/ai-reasoning/rules/suggest", response_model=ReasoningResult)
def rules_suggest(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, suggest_rules, "ai_reasoning.rules.suggest", principal)


@router.post("/ai-reasoning/fmea/enrich", response_model=ReasoningResult)
def fmea_enrich(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, enrich_fmea, "ai_reasoning.fmea.enrich", principal)


@router.post("/ai-reasoning/tests/gaps", response_model=ReasoningResult)
def tests_gaps(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, analyze_test_gaps, "ai_reasoning.tests.gaps", principal)


@router.post("/ai-reasoning/impact/summarize", response_model=ReasoningResult)
def impact_summarize(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, summarize_impact, "ai_reasoning.impact.summarize", principal)


@router.post("/ai-reasoning/pcb/blockers", response_model=ReasoningResult)
def pcb_blockers(req: ReasoningRequest, principal: Principal = Depends(get_principal)) -> ReasoningResult:
    return _run(req, explain_pcb_blockers, "ai_reasoning.pcb.blockers", principal)
