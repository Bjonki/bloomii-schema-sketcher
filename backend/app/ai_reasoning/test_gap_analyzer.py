"""Test gap analysis.

Finds missing and weak tests from the FMEA top risks, requirements, test plan
and sensor-quality procedures, and proposes concrete test cases tied to the
uncovered risk/requirement. Proposals only; user approves.
"""

from __future__ import annotations

from .reasoning_types import (
    ProposalType,
    ReasoningKind,
    ReasoningProposal,
    ReasoningRequest,
    ReasoningResult,
    ReasoningSection,
    as_list,
    retrieve_sources,
    summarize_line,
    synthesize,
)


def analyze_test_gaps(req: ReasoningRequest) -> ReasoningResult:
    ctx = req.projectContext
    fmea = as_list(ctx.get("fmeaTopRisks"))
    requirements = as_list(ctx.get("requirements"))
    test_plan = ctx.get("testPlan", {}) or {}
    sensor_quality = as_list(ctx.get("sensorQuality"))

    sources, _ = retrieve_sources(req.projectId, req.query or "test coverage gaps", req.scope)
    narrative, used_live = synthesize(
        "Identify missing and weak tests for this greenhouse sensor design based on the FMEA top risks, "
        "requirements, test plan and sensor-quality procedures. Propose specific test cases and say which are "
        "needed before PCB, greenhouse test, or pilot.",
        sources,
    )

    proposals: list[ReasoningProposal] = []
    missing: list[str] = []
    weak: list[str] = []

    # 1) FMEA risks without tests.
    for f in fmea:
        if isinstance(f, dict) and not f.get("hasTest", False):
            code = f.get("code", "risk")
            missing.append(f"{code}: {f.get('failureMode', '')}")
            proposals.append(_test_proposal(f.get("failureMode", str(code)), f"Cover FMEA risk {code}", "before_bringup", "major", sources))

    # 2) Requirements without coverage.
    for r in requirements:
        if isinstance(r, dict) and (r.get("status") == "unsatisfied" or r.get("hasTest") is False):
            rc = r.get("code", r.get("id", "requirement"))
            missing.append(f"Requirement {rc} uncovered")
            proposals.append(_test_proposal(f"Verify requirement {rc}", f"Cover requirement {rc}", "before_pcb_manufacture", "warning", sources))

    # 3) Sensor-quality procedures not linked to tests.
    for p in sensor_quality:
        if isinstance(p, dict) and not p.get("hasTest", False):
            name = p.get("name", p.get("code", "sensor procedure"))
            missing.append(f"Sensor procedure {name} not in test plan")
            proposals.append(_test_proposal(f"Run calibration/quality check: {name}", "Sensor-quality coverage", "before_greenhouse_test", "warning", sources))

    # 4) Weak tests (must-priority not passed).
    for tc in as_list(test_plan.get("weakCases")):
        if isinstance(tc, dict):
            weak.append(str(tc.get("title", tc)))

    return ReasoningResult(
        kind=ReasoningKind.TEST_GAPS,
        summary=summarize_line(narrative) if proposals else "Coverage looks reasonable for the provided context.",
        sections=[
            ReasoningSection(title="Missing tests", items=missing or ["(none)"]),
            ReasoningSection(title="Weak tests", items=weak or ["(none)"]),
            ReasoningSection(title="Before PCB manufacture", items=[p.title for p in proposals if p.dueStage == "before_pcb_manufacture"] or ["(none)"]),
            ReasoningSection(title="Before greenhouse test", items=[p.title for p in proposals if p.dueStage == "before_greenhouse_test"] or ["(none)"]),
        ],
        proposals=proposals,
        sourceCitations=sources,
        assumptions=(["No indexed sources retrieved — grounded in provided context only."] if not sources else []),
        confidence="medium",
        usedLiveModel=used_live,
    )


def _test_proposal(failure_mode: str, rationale: str, stage: str, severity: str, sources) -> ReasoningProposal:  # noqa: ANN001
    return ReasoningProposal(
        proposalType=ProposalType.TEST_CASE,
        title=f"Verify: {failure_mode}",
        description=rationale,
        rationale=rationale,
        severity=severity,
        dueStage=stage,
        targetModule="test_plan",
        sourceCitations=sources[:2],
        payload={"title": f"Verify: {failure_mode}", "purpose": failure_mode},
        confidence="medium",
    )
